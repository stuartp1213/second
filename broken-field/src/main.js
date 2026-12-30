import { World, DT, YD, GOAL, noInjuries, grade, treat, PART_NAMES } from './world.js';
import { CHAPTERS, LEVELS, levelSetup, medals } from './levels.js';
import * as Progress from './progress.js';
import { LOOKS, KITS } from './looks.js';
import { View } from './view.js';
import { fetchSuit } from './figure.js';
import { scans } from './materials.js';
import { portraits } from './crowd.js';
import { Tape, capture, sizeOf } from './snapshot.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { J } from './body.js';
import { Replay } from './replay.js';
import * as Reel from './clip.js';
import * as Locker from './locker.js';
import { PANEL, ME, anyone } from './person.js';
import { PARTY } from './poses.js';
import { landed } from './gait.js';
import { Haptics } from './haptics.js';
import { FULL, LEFT, REST, bruise, health, shown, offers, mend, bill, pays, needs } from './health.js';
import { Perf, LEGS, pilot } from './perf.js';

const $ = (id) => document.getElementById(id), css = (h) => '#' + h.toString(16).padStart(6, '0');
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- saved progress
const KEY = 'broken-field-1'; // the game's first name; changing it would lose everyone's progress
const save = { best: {}, all: false, outfit: 'football', tint: 'own', kit: 'blaze', helmet: 'wing', party: 'mix', me: {}, off: [], seen: 0, sound: true, tilt: false, sides: true, replays: true, buzz: true, gore: true, gfx: 'high', blur: true, meter: false };
try { const was = localStorage.getItem(KEY); Object.assign(save, JSON.parse(was || '{}')); if (was && !(save.v >= 2)) localStorage.setItem(KEY + '-ten', was); else if (was && !(save.v >= 3)) localStorage.setItem(KEY + '-three', was); } catch {} // the game as it was with ten levels, or with three drives to a level, is kept, just in case
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const { medalFor } = Progress, won = () => Progress.won(save); if (!(save.v >= 3)) { Progress.update(save); store(); } save.purse ??= 0; save.hurt ??= 0; save.inj = { ...noInjuries(), ...save.inj };

await Promise.race([document.fonts.load('40px "Lilita One"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
portraits(); await Promise.all([scans().catch(() => scans()).catch(() => {}), ...['football', ...(save.outfit !== 'football' ? [save.outfit] : [])].map((n) => fetchSuit(n).catch(() => fetchSuit(n)))]).catch(() => fetchSuit('football')); // a second go, in case the line dropped
let view; try { view = new View($('view'), save.gfx); } catch (e) { $('nogl').hidden = false; throw e; }
const snd = new Sound(), input = new Input({ view: $('view'), pad: $('pad'), stick: $('stick'), boxes: [...document.querySelectorAll('.box')] });
view.gore = save.gore; view.blur = save.blur; snd.on = save.sound; input.tiltOn = save.tilt; input.taps = save.sides; view.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; view.onThunder = (at) => G.mode !== 'title' && snd.thunder(at);
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
const hap = new Haptics(), feel = (name, k) => hap.feel(name, k); hap.on = save.buzz;
const perf = new Perf({ gl: view.r.getContext() }), tell = () => { perf.set = Object.fromEntries(['gfx', 'blur', 'tilt', 'sides', 'gore', 'replays', 'sound', 'buzz'].map((k) => [k, save[k]])); }; tell();

const G = { mode: 'title', li: 0, tries: 0, hurt: 0, inj: noInjuries(), world: null, snap: null, tape: null, acc: 0, scale: 1, slow: 0, tick: 0, power: 0 };
window.game = G; // for the test harness

// ---------------------------------------------------------------- set-up
function loadWorld(setup) {
  const n = won(), began = performance.now(), w = G.world = new World({ ...setup, jukes: Locker.moveset(save, n), party: Locker.partyFor(save, n) });
  const me = Locker.dress(save, n), foe = KITS[setup.foe]; view.setScene(setup.look, w, setup.venue, G.fans = { home: [me.jersey, me.trim], away: [foe.jersey, foe.trim] }); view.paint(w, setup.foe, me); // the crowd wears your colours
  G.kinds = w.props.map((p) => p.kind); G.snap = new Float32Array(sizeOf(w)); G.tape = new Tape(w, 9); G.acc = 0; G.scale = 1; G.slow = 0; G.tick = 0; G.pend = null; G.camYaw = 0; G.sx = 0; G.sz = 1.5; G.rush = 0; G.heard = null; G.cut = true;
  G.shown = {}; // cached HUD values
  perf.mark('load', Math.round(performance.now() - began)); perf.skip();
}
function titleScene() {
  G.mode = 'title'; input.enabled = false;
  loadWorld({ look: 'day', venue: 'bowl', foe: 'violet', items: [{ k: 'big', x: -1.6, y: -5.5 }, { k: 'missile', x: 1.6, y: -5 }, { k: 'backer', x: 3.6, y: -7 }, { k: 'diver', x: -4, y: -7.5 }, { k: 'dummy', x: 5.6, y: -4 }, { k: 'cone', x: 2.4, y: 1.6 }, { k: 'cone', x: -2.2, y: 2 }] });
  for (const d of G.world.defenders) { d.yaw = 0; d.settle(d.cur); }
}
// He brings his body with him from the last level, and whatever is left in the truck meter. The speed test has a man of its own.
function startLevel(li) { if (G.bench) Object.assign(G, { hurt: 0, inj: noInjuries(), power: 0 }); else { save.last = li; G.hurt = save.hurt; G.inj = { ...save.inj }; store(); } G.li = li; G.tries = 0; G.grime = null; view.hose(); kickOff(); }
const keep = () => { if (G.bench) return; save.hurt = G.hurt; save.inj = { ...G.inj }; store(); };
function kickOff(again) {
  const s = levelSetup(G.li);
  loadWorld({ ...s, injuries: G.inj, power: G.power, grime: G.grime, worn: 0.15 + 0.1 * Math.min(5, G.tries) }); // everybody gets muckier as it goes on
  $('again2').hidden = true; G.blow = null;
  G.intro = again === true ? 1 : 0; $('feed').textContent = '';
  G.tale = false; G.mode = 'play'; input.reset(); input.live = false; input.enabled = true; show(null);
  $('hud').hidden = false; $('hud').className = G.bench ? 'test' : ''; $('pops').textContent = '';
  $('rWave').textContent = `Level ${G.li + 1}: ${LEVELS[G.li].name}`; $('rTip').textContent = tip(s.tip);
  $('rGo').textContent = document.body.classList.contains('touch') ? 'Tap to hike' : 'Press space to hike'; $('ready').style.display = '';
  $('hud').classList.add('pre'); G.shown.hp = null; view.screen(LEVELS[G.li].name.toUpperCase(), `LEVEL ${G.li + 1}`); if (Math.random() < 0.6) view.react('wave'); // a bit of fun while they wait
}
const touchy = () => document.body.classList.contains('touch');
function tip(id) {
  const hurt = Object.keys(G.inj).filter((k) => grade(G.inj[k]));
  const t = {
    // two thumbs, keyboard, one thumb, tilt, tapping the sides
    juke: ['Drag left or right on the left side to steer. When a ring lights up under a defender, juke.', 'Steer with A and D. When a ring lights up under a defender, juke with Q or E.', 'Drag your thumb anywhere to steer. When a ring lights up under a defender, flick left or right to juke.', 'Tip the phone to steer. When a ring lights up under a defender, swipe left or right to juke.', 'Tap or hold a side of the screen to steer. When a ring lights up under a defender, juke with the corner buttons.'],
    sprint: ['Beaten defenders get up and chase. Arrows show how close they are. Push the stick up to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Hold W to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Push your thumb up and hold to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Hold a thumb anywhere to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Hold the middle of the screen to sprint clear.'],
    showboat: ['Hold the star to showboat for points. Milk it and the pack will run you down, and the points are gone.', 'Hold V to showboat for points. Milk it and the pack will run you down, and the points are gone.'],
    turn: ['Boxed in? Keep the stick over and he keeps turning, as far round as you like. Let go and he runs straight on from there.', 'Boxed in? Keep A or D held and he keeps turning, as far round as you like. Let go and he runs straight on from there. S runs him back toward you.', 'Boxed in? Keep your thumb over and he keeps turning, as far round as you like. Let go and he runs straight on from there.', 'Boxed in? Keep the phone tipped and he keeps turning, as far round as you like. Level it and he runs straight on from there.', 'Boxed in? Keep holding a side and he keeps turning, as far round as you like. Let go and he runs straight on from there.'],
    wind: ['Every move costs stamina, and so does sprinting. Run out and all you can do is run.'],
    jump: ['Clear hurdles with the hurdle button. Clip one and you will trip.', 'Clear hurdles with space. Clip one and you will trip.', 'Flick up to clear hurdles. Clip one and you will trip.', 'Swipe up to clear hurdles. Clip one and you will trip.', 'Swipe up anywhere to clear hurdles. Clip one and you will trip.'],
    dive: ['Blue rings and blue helmets dive low. Hurdle them.', 'Blue rings and blue helmets dive low. Hurdle them with space.', 'Blue rings and blue helmets dive low. Flick up to hurdle them.', 'Blue rings and blue helmets dive low. Swipe up to hurdle them.', 'Blue rings and blue helmets dive low. Swipe up anywhere to hurdle them.'],
    zone: ['Run over the painted panels. They pay what they say, times your multiplier.'],
    red: ['Red ground is out of bounds. It squeezes you towards them, so pick your way through early.'],
    fork: ['The field splits. The tighter way round has the bigger panel.'],
    spin: ['Linemen stay on their feet and grab. If one gets hold of you, tap anywhere on the screen, fast, to shove him off.', 'Linemen stay on their feet and grab. If one gets hold of you, hammer any key to shove him off.'],
    slide: ['Slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.', 'Slide with C, under tacklers who leave their feet or into the legs of anyone standing. Not at blue helmets.', 'Flick down to slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.', 'Swipe down to slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.', 'Swipe down anywhere to slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.'],
    truck: ['Beating defenders fills the truck meter. When it is full, run someone over.', 'Beating defenders fills the truck meter. When it is full, press T and run someone over.'],
    walls: ['Walls do not move. Find the gap, and let defenders find the wall.'],
    missile: ['Red helmets come fast but cannot turn. Wait, then juke.'],
    mud: ['Mud and rain: cut early, because you will slide.'],
    team: ['They work together now. A shout means a plan: one herds you at the sideline while his mate waits there, or two come at you one high and one low.'],
  }[id];
  const how = !touchy() ? 1 : input.tilting ? 3 : input.sides ? 4 : input.one ? 2 : 0;
  if (t) return t[how] || t[input.one && how !== 4 ? 2 : 0] || t[0];
  if (hurt.length) return `Playing hurt: ${hurt.map((k) => PART_NAMES[k] + (grade(G.inj[k]) === 2 ? ' broken' : ' sore')).join(', ')}. The trainer can see to that between levels.`;
  if (hp() <= 30) return 'One more big hit could finish him. Play it safe, and see the trainer.';
  return '';
}
const hp = (inj = G.inj) => health(G.hurt, inj), tone = (h) => (h <= 30 ? 'low' : h <= 60 ? 'mid' : '');
// A failed run takes its toll, and says how much.
function toll(w, e) { const was = hp(); G.tries++; G.hurt += bruise(G.li, e); return -Math.round(Math.max(1, was) - Math.max(0, hp(w.injuries))); }

input.onTap = (x, y) => { if (x === undefined || $('hud').querySelectorAll('.tap').length > 5) return; const e = document.createElement('i'); e.className = 'tap'; e.style.left = x + 'px'; e.style.top = y + 'px'; e.onanimationend = () => e.remove(); $('hud').append(e); }; // a ring where each tap lands
input.onGo = () => {
  snd.unlock();
  if (G.mode === 'replay') { if (!G.clip) endReplay(); return; }
  if (G.mode === 'play' && G.pend && ((G.world.state === 'td' && G.world.stateT > 1.4) || G.tale || (G.world.state === 'oob' && G.world.stateT > 0.7))) { G.pend.t = 0; return; }
  if (G.mode === 'play' && G.world.state === 'ready' && G.world.stateT > 0.35) { G.go = true; input.recentre(); setTimeout(() => (input.live = true), 250); }
};

// ----------------------------------------------------------- game events
const worth = (n) => (n > 0 ? '+' + n : `\u2212${-n} health`);
function pop(text, pts, cls = '') { view.screen(text.replace(/!$/, '').toUpperCase(), pts ? worth(pts) : ''); const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; if (pts) { const s = document.createElement('small'); s.textContent = worth(pts); e.append(s); } const box = $('pops'); if (!cls.includes('huge')) for (const o of [...box.children]) if (!o.classList.contains('bad')) o.remove(); if (cls.includes('bad')) e.style.top = '38%'; box.append(e); setTimeout(() => e.remove(), cls.includes('huge') ? 2200 : 1100); }
// Running list of tricks in the current combo.
function feed(name, pts) { const e = document.createElement('div'); e.innerHTML = `<span>${name}</span><b>${pts}</b>`; const f = $('feed'); f.append(e); while (f.children.length > 5) f.firstChild.remove(); }
const HOW = { cut: 'Juked!', hop: 'Jump cut!', fake: 'Sold the fake!', cross: 'Crossed over!', spin: 'Spun out!', stutter: 'Froze him!', swim: 'Swam past!', whirl: 'Flying spin!', jump: 'Hurdled!', slide: 'Slid under!' };
// How loud somebody is from here, and on which side.
function near(d) { const p = G.world.player, dx = d.x - p.x, dz = d.z - p.z, r = Math.hypot(dx, dz) || 1; return [clamp(1 - (r - 1.5) / 11, 0, 1), clamp((dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) / r, -1, 1)]; }
function handle(e, w) {
  const p = w.player, dirt = LOOKS[w.level.look].weather === 'snow' ? [0xffffff, 0xcfe6fb] : [0x3a9a3d, 0x8a5a36, 0x62d65a];
  switch (e.type) {
    case 'snap': $('ready').style.display = 'none'; $('hud').classList.remove('pre'); snd.hut(); break;
    case 'step': for (const [k, j] of [['legL', J.KNL], ['legR', J.KNR], ['armL', J.HAL], ['armR', J.HAR]]) if (grade(w.injuries[k]) === 2) { const [x, y, z] = p.at(j); view.blood(x, y, z, 2, 0.8); } // leaves a trail
      e.muddy ? snd.splash() : snd.step(e.hard); if (e.muddy || e.hard) view.burst(e.x, 0.05, e.z, { n: e.muddy ? 14 : 5, v: 2.6, r: e.muddy ? 0.026 : 0.014, cols: e.muddy ? [0x2e1c0e, 0x4a3019] : dirt, life: 0.45, up: 1.3 }); break;
    case 'move': snd.whoosh(e.move); feel('move'); if (e.move === 'left' || e.move === 'right' || e.move === 'spin') view.mark('skid', p.x, p.z, 0.75, Math.atan2(p.vx, -p.vz)); if (e.move !== 'jump') view.burst(p.x, 0.06, p.z, { n: 16, v: 2.4, cols: dirt, r: 0.018 }); if (e.move === 'truck') pop('Truck stick!'); if (e.move === 'slide') snd.slide(); break;
    case 'winded': snd.puff(); pop('Out of breath', 0, 'bad'); feel('winded'); break;
    case 'commit': if (e.d.rear) feel('behind'); { const [k, pan] = near(e.d); if (k > 0.3) snd.lunge(k, pan); } break; // you can hear him go for you, and from which side
    case 'crash': { const k = clamp(e.v / 6.5, 0.25, 1), [q, pan] = e.d ? near(e.d) : [1, 0]; snd.crash(k * q * (e.d ? 0.7 : 1), pan); if (!e.d && G.mode === 'play') { feel('land', k); view.shake = Math.max(view.shake, 0.1 * k); } break; }
    case 'land': snd.step(true); view.mark('divot', p.x, p.z, 0.26, p.yaw); view.burst(p.x, 0.05, p.z, { n: 14, v: 2, cols: dirt, r: 0.018 }); break;
    // left it to the last blink: the world stops to watch, and pays up once he is past
    case 'nick': G.scale = 0.16; G.slow = 0.34; view.focus = 1; view.react('up', 1.6); snd.still(); feel('nick'); break;
    case 'call': snd.shout(); pop(e.play === 'trap' ? `Trap on the ${e.side * Math.cos(G.camYaw) < 0 ? 'left' : 'right'}!` : 'High and low!', 0, 'bad call'); feel('call'); break;
    case 'handDown': snd.step(true); snd.fall(0.35); feel('hand'); view.burst(e.x, 0.05, e.z, { n: 18, v: 2.4, cols: dirt, r: 0.02 }); view.mark('divot', e.x, e.z, 0.3, p.yaw); break;
    case 'saved': pop('Kept his feet!', e.pts); feed('Balance', e.pts); snd.ding(w.combo); snd.cheer(); break;
    case 'spiked': snd.hit(5); feel('spike'); view.burst(p.x, 0.05, p.z, { n: 20, v: 3, cols: dirt, r: 0.02 }); snd.cheer(); break;
    case 'evade': if (e.fine) { snd.ding(w.combo + 4); snd.phew(); pop('Cut it fine!', e.pts, 'fine'); feed('Last second', e.pts); G.scale = 0.4; G.slow = 0.3; view.focus = Math.max(view.focus, 0.7); view.burst(p.x, 1, p.z, { n: 18, v: 4.5, cols: [0x7df9ff, 0xffffff, 0xffd21f], r: 0.04, g: 2 }); feel('fine'); G.hype = 1; break; }
      snd.ding(w.combo); snd.cheer(); pop(e.rear ? 'Shaken off!' : HOW[e.style || e.how] || (e.close ? 'Too close!' : 'Beaten!'), e.pts); feed({ cut: 'Juke', hop: 'Jump cut', fake: 'Fake', cross: 'Crossover', spin: 'Spin', stutter: 'Stutter step', swim: 'Swim move', whirl: 'Flying spin', jump: 'Hurdle', slide: 'Slide' }[e.style || e.how] || 'Dodge', e.pts); G.hype = 1; break;
    case 'stiffed': snd.hit(6); snd.ding(w.combo); view.pow(e.x, e.y, e.z, 0.7); view.shake = 0.12; feel('stiff'); pop('Stiff arm!', e.pts); { const [x, y, z] = e.d.at(J.HEAD); view.blood(x, y, z, 7, 3.5); view.teeth(x, y, z, 5); } feed('Stiff arm', e.pts); freeze(0.05, e.d); G.hype = 1; break;
    case 'swept': { view.react('up', 1.2); const [x, y, z] = e.d.at(J.KNL); snd.hit(7); snd.ding(w.combo); view.pow(x, y + 0.2, z, 0.7); view.shake = 0.16; feel('swept'); pop('Swept!', e.pts); feed('Slide tackle', e.pts); view.blood(x, y, z, 12, 4); view.teeth(e.d.x, 1.4, e.d.z, 4); freeze(0.06, e.d); G.hype = 1; break; }
    case 'truck': snd.hit(10); view.react('up', 1.6); view.pow(e.d.x, 1.1, e.d.z, 1.3); view.shake = 0.3; feel('flat'); pop('Flattened!', e.pts); { const [x, y, z] = e.d.at(J.HEAD); view.blood(x, y, z, 30, 6); view.teeth(x, y, z, 9); snd.squelch(); } feed('Truck', e.pts); freeze(0.08, e.d); G.hype = 1; view.burst(e.d.x, 1, e.d.z, { n: 14, v: 5, cols: [0xffd21f, 0xffffff, 0xff5a2c] }); break;
    case 'showboat': pop('Showboat', e.pts); feed('Showboat', e.pts); break;
    case 'showLost': pop(`${e.pts} showboat lost`, 0, 'bad'); break;
    case 'comboEnd': $('feed').textContent = ''; break;
    case 'zone': snd.ding(w.combo + 2); pop('Bonus!', e.pts); feed('Bonus panel', e.pts); feel('move'); view.burst(p.x, 0.4, p.z, { n: 18, v: 4, cols: [e.z.pts >= 800 ? 0xff2f8e : e.z.pts >= 400 ? 0xffc414 : 0x14e0cc, 0xffffff], r: 0.08 }); break;
    case 'grab': snd.grab(); feel('grab'); G.strain = 0.3; pop(touchy() ? 'Grabbed!' : 'Grabbed! Tap F', 0, 'bad'); if (w.t - (G.grabbed ?? -9) > 1.5) { G.scale = 0.35; G.slow = 0.28; } G.grabbed = w.t; break; // a beat to see what has happened
    case 'shove': snd.hit(1.5 + 2 * e.k); feel('shove', e.k); view.shake = Math.max(view.shake, 0.04 + 0.05 * e.k); break;
    case 'shovedOff': snd.hit(6); snd.ding(w.combo); if (e.free) snd.cheer(); feel('free'); view.pow(e.x, e.y, e.z, 0.7); view.shake = 0.14; pop('Shoved off!', e.pts); feed('Shoved off', e.pts); freeze(0.045, e.d); G.hype = 1; break;
    case 'breakFree': pop('Broke free!'); feel('free'); snd.cheer(); break;
    case 'noArm': pop(`${e.side < 0 ? 'Left' : 'Right'} arm is broken`, 0, 'bad'); feel('hurt', 0.5); break;
    case 'injury': { const j = { legL: J.KNL, legR: J.KNR, armL: J.ELL, armR: J.ELR, ribs: J.CHEST }[e.part], [x, y, z] = p.at(j); view.blood(x, y, z, e.grade === 2 ? 34 : 10, e.grade === 2 ? 5.5 : 3); if (e.grade === 2) { snd.squelch(); G.scale = 0.2; G.slow = 0.4; } } if (e.grade === 2) snd.crack(); else { snd.hurt(0.6, 0.08); snd.gasp(0.5); } pop(cap(PART_NAMES[e.part]) + (e.part === 'ribs' ? ' ' : ' ') + (e.grade === 2 ? (e.part === 'ribs' ? 'cracked!' : 'broken!') : 'hurt'), 0, 'bad'); feel(e.grade === 2 ? 'snap' : 'hurt'); break;
    case 'hit': snd.hit(e.v * (e.player ? 1 : 0.5), !e.player); if (e.v > 4.5) { view.blood(e.x, e.y, e.z, Math.min(30, e.v * 2.2 | 0), 2 + e.v * 0.35); if (e.v > 7) { view.teeth(e.x, e.y + 0.3, e.z, 5); snd.squelch(); } } if (e.player) { view.shake = Math.max(view.shake, Math.min(0.35, e.v * 0.04)); if (e.v > 0.8) feel('hit', e.v / 9); if (e.v > 4) view.pow(e.x, e.y, e.z, Math.min(0.9, e.v * 0.085)); } view.burst(e.x, e.y, e.z, { n: Math.min(12, 3 + e.v | 0), v: 1.5 + e.v * 0.35, cols: dirt, r: 0.02 }); break;
    case 'prop': snd.clunk(e.kind, e.v); view.burst(e.x, e.y, e.z, { n: 6, v: 2.5, cols: [0xffffff, 0xffd21f], r: 0.05 }); if (e.player && e.kind !== 'cone') { view.shake = Math.max(view.shake, Math.min(0.2, e.v * 0.03)); feel('prop'); } break;
    case 'thud': snd.fall(0.35); view.mark('divot', e.x, e.z, 0.65); view.burst(e.x, 0.05, e.z, { n: 16, v: 2, cols: dirt, r: 0.02 }); break;
    case 'tackled': { G.blow = { v: e.v, clash: e.clash }; G.marked = view.mkI; G.hitBy = e.d ? 1 + w.defenders.indexOf(e.d) : 0; view.mark('divot', p.x, p.z, 0.9); const k = clamp((e.clash || e.v) / 15, 0.35, 1); freeze(0.05 + 0.06 * k, e.d); G.scale = 0.28; G.slow = 0.55; snd.slam(k); snd.gasp(k); view.shake = Math.max(view.shake, 0.16 + 0.3 * k); feel('slam', k); break; } // everything stops for a blink as it lands
    case 'down': snd.whistle(); snd.groan(); view.react('down', 3); pop(e.yards < 99.5 ? `Down at the ${Math.round(e.yards)}` : 'Inches short!', G.bench ? 0 : toll(w, G.blow || {}), 'bad'); w.stay = hp(w.injuries) <= 0 || Math.max(grade(w.injuries.legL), grade(w.injuries.legR)) === 2; G.pend = { t: 0.9, f: () => failed() }; break;
    case 'oob': snd.whistle(); view.react('down', 1.6); pop(e.red ? 'In the red' : 'Out of bounds', G.bench ? 0 : toll(w, G.blow), 'bad'); G.pend = { t: 2.6, f: () => failed(true) }; break;
    case 'td': snd.roar(); view.react('up', 6); snd.horn(); pop('Touchdown!', 0, 'huge'); setTimeout(() => G.mode === 'play' && pop(e.band === 500 ? 'Dead centre' : 'End zone', e.band), 500); feel('score'); if (e.dive) { G.scale = 0.35; G.slow = 0.6; } for (let i = 0; i < 6; i++) view.burst(p.x + (i - 2.5) * 1.5, 2.5, p.z - 2, { n: 26, v: 5, cols: [0xffc414, 0xff2f74, 0x14c4b4, 0xffffff], g: 3, life: 1.8, r: 0.04 }); G.pend = { t: 6, f: scored }; $('hud').classList.add('won'); setTimeout(() => { if (G.mode === 'play' && G.world === w) $('again2').hidden = false; }, 900); G.tdAt = G.tape.count; break;
  }
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function scored() {
  if (G.bench) return kickOff(true);
  const w = G.world; G.inj = { ...w.injuries }; G.power = w.power; levelDone(w.stats.clean ? treat(G.inj) : null);
}
function failed(noReplay) {
  if (G.bench) return kickOff(true);
  const w = G.world; G.inj = { ...w.injuries }; G.power = w.power * 0.5; G.grime = [...w.player.grime]; keep();
  if (save.replays && !noReplay && G.tape.length > 1) startReplay(); else afterFail();
}
// Back to the field for a moment after the tackle: he picks himself up, or cannot, and the others have their say. A tap moves on.
function afterFail() {
  if (G.world.state === 'down' && !G.tale) { G.tale = true; G.mode = 'play'; G.slow = G.stop = 0; G.scale = 1; G.cut = true; G.taleAn = Math.random() < 0.5 ? 2.2 : -2.2; $('hud').className = 'tale'; input.enabled = true; G.pend = { t: G.world.stay ? 3 : 4.4, f: afterFail }; return; }
  G.tale = false; $('hud').className = ''; if (hp() <= 0) gameOver(); else if (hp() <= 35 && needs(G.li, G.hurt, G.inj, save.purse)) trainer('Try again', () => kickOff(true)); else wipe(() => kickOff(true));
}

// Between levels, and before another go when he is in a bad way: the purse buys health back. go: what the button says; on: what it does.
function trainer(go, on) {
  const li = G.li, list = offers(li, save.hurt, save.inj), h = shown(health(save.hurt, save.inj)), same = G.screen === 'trainer';
  $('trainer').innerHTML = `<h2>Trainer</h2><p>${list.length ? 'He plays the next one in the shape he is in now.' : 'Good as new.'}</p><div class="hb ${tone(h)}"><i style="width:${same ? G.barAt : h}%"></i><b>Health ${h}</b></div><div class="fix">${list.map((o, i) => `<button data-i="${i}" ${o.cost > save.purse ? 'disabled' : ''}><span>${o.name}<small>${o.id === 'bath' ? 'Ice bath' : o.state === 2 ? 'Broken' : 'Sore'}</small></span><span class="up">+${o.gain}</span><span class="cost">${o.cost.toLocaleString()}</span></button>`).join('')}</div><div class="purse"><div><b>${save.purse.toLocaleString()}</b>In your purse</div></div><button class="go" id="playOn">${go}</button>`;
  G.barAt = h; if (same) { const bar = $('trainer').querySelector('.hb i'); void bar.offsetWidth; bar.style.width = h + '%'; }
  if (!same) { G.mode = 'result'; input.enabled = false; $('hud').hidden = true; show('trainer'); }
  for (const b of $('trainer').querySelectorAll('.fix button')) b.onclick = () => { const o = list[b.dataset.i]; if (save.purse < o.cost) return; save.purse -= o.cost; save.hurt = mend(o.id, save.hurt, save.inj); G.hurt = save.hurt; G.inj = { ...save.inj }; store(); snd.unlock(); snd.tap(); perf.mark('trainer', o.id); trainer(go, on); };
  $('playOn').onclick = () => tapGo(on);
}
// The way into a level: past the trainer first, if he needs it and can pay.
function enter(li) { G.li = li; if (needs(li, save.hurt, save.inj, save.purse)) trainer(`Play level ${li + 1}`, () => startLevel(li)); else startLevel(li); }

// --------------------------------------------------------------- replays
// after a tackle it comes on by itself; after a touchdown it is there if you ask for it
function startReplay(td) {
  G.mode = 'replay'; const T = G.tape, rolled = T.count / 60 - T.length; G.after = td ? scored : afterFail; G.pend = null; G.stop = G.slow = 0; G.scale = 1; view.focus = 0;
  G.rep = new Replay(T, 1 + G.world.defenders.length, (td ? G.tdAt : G.hitCount) / 60 - rolled, { by: td ? 0 : G.hitBy, td: !!td }); G.rep.frame = G.snap;
  $('hud').className = 'rep'; $('pops').textContent = ''; $('film1').hidden = !Reel.kind(); $('skipNote').textContent = 'tap to skip'; G.cut = true;
}
function endReplay() {
  if (G.mode !== 'replay') return; const c = G.clip; G.clip = null; G.mode = 'wait'; view.mk.count = Math.min(view.mkN, view.mkI); $('hud').className = ''; if (!c) return G.after(); if (c.dead) return;
  $('filmNote').textContent = 'One moment…'; $('clipShare').hidden = $('clipSave').hidden = true; input.enabled = false; $('hud').hidden = true; show('clip');
  c.stop().then(async (b) => { if (G.screen !== 'clip') return; G.film = b; const v = $('film'); v.poster = c.c.toDataURL('image/jpeg', 0.7); v.src = URL.createObjectURL(b); v.play().catch(() => {}); const kept = await Reel.keep(b).catch(() => false), can = Reel.canShare(b); $('filmNote').textContent = kept ? 'Saved to your gallery, in GridBlocked.' : ''; $('clipShare').hidden = !can; if (!kept) $('clipSave').hidden = !(await Reel.canSave()); }).catch(() => { $('filmNote').textContent = 'That one could not be saved.'; });
}
$('film1').onclick = () => { if (G.mode !== 'replay' || G.clip) return; snd.unlock(); try { G.clip = new Reel.Clip($('view'), snd.feed(), `Level ${G.li + 1}: ${LEVELS[G.li].name}`); } catch { $('film1').hidden = true; return; } G.rep.rewind(); $('hud').classList.add('rec'); $('skipNote').textContent = 'recording'; };
$('again2').onclick = () => { if (G.mode !== 'play' || G.world.state !== 'td') return; $('again2').hidden = true; snd.tap(); startReplay(true); };
$('clipShare').onclick = () => Reel.share(G.film); $('clipSave').onclick = async () => { $('filmNote').textContent = await Reel.download(G.film); };
function closeClip() { const v = $('film'); v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute('src'); G.film = null; show(null); $('hud').hidden = false; input.enabled = true; G.after(); }
$('clipOn').onclick = () => { snd.tap(); closeClip(); };

// --------------------------------------------------------------- results
function levelDone(fixed) {
  const w = G.world, T4 = Object.fromEntries(Object.entries(w.tally).map(([k, v]) => [k, Math.round(v)])), base = Math.round(w.score), left = shown(hp()) * LEFT, s = base + left, li = G.li, old = save.best[li], m = medalFor(li, s), T = medals(li), had = won(), pay = pays(base, old);
  save.best[li] = Math.max(old || 0, s); save.purse += pay; G.hurt = Math.max(0, G.hurt - REST); keep();
  const last = li === LEVELS.length - 1, end = li % 10 === 9, now = won(), got = Locker.earned(had, now, save), next = Locker.nextUp(now, save), h = shown(hp()), called = (o) => (o.shelf === 'party' ? PARTY[o.id].name : o.name) + ' ' + Locker.WHAT[o.shelf].toLowerCase();
  const prizes = got.length ? `<p id="prizes">New in the locker room: ${got.map((o) => `<b>${called(o)}</b>`).join(', ')}</p>` : fixed ? `<p>Untouched, so your ${PART_NAMES[fixed]} got seen to for free.</p>` : next ? `<p>${next.need - now} more ${next.need - now > 1 ? 'medals' : 'medal'} for the ${called(next)}</p>` : '';
  $('result').innerHTML = `<h2>${last ? 'Champion!' : end ? `${CHAPTERS[(li - 9) / 10].name}: done` : 'Level cleared'}</h2><div class="big">${s.toLocaleString()}${s > old ? '<small> New best</small>' : ''}</div><div class="board">${[['Yards', T4.yards], ['Tricks', T4.tricks], ['Showboat', T4.showboat], ['Touchdown', T4.touchdowns], ['Health left', left]].map(([n, v]) => `<div><b>${v.toLocaleString()}</b>${n}</div>`).join('')}</div><div class="meds">${['Bronze', 'Silver', 'Gold'].map((n, i) => `<div class="${m > i ? 'on' : ''}"><span class="med m${i + 1}"></span>${n}<br>${T[i].toLocaleString()}</div>`).join('')}</div>${prizes}<div class="take"><span>Purse <b>${save.purse.toLocaleString()}</b> <i>+${pay.toLocaleString()}</i></span><span class="${tone(h)}">Health <b>${h}</b></span></div><div class="row">${last ? '' : `<button class="go" id="next">Next ${end ? 'chapter' : 'level'}</button>`}<button id="again">Play again</button><button id="menuBtn">Menu</button></div>`;
  finish(); if ($('next')) $('next').onclick = () => tapGo(() => enter(li + 1));
}
function gameOver() {
  const cost = bill(G.li, G.hurt, G.inj, save.purse); save.purse -= cost; G.hurt = 0; G.inj = noInjuries(); G.power = 0; keep();
  $('result').innerHTML = `<h2>Carried off</h2><p>He could take no more on level ${G.li + 1}, ${LEVELS[G.li].name}. The hospital has put him back together${cost ? ` for ${cost.toLocaleString()} points` : ', and let him off the bill'}.</p><div class="take"><span>Purse <b>${save.purse.toLocaleString()}</b>${cost ? ` <i class="less">\u2212${cost.toLocaleString()}</i>` : ''}</span><span>Health <b>${FULL}</b></span></div><div class="row"><button class="go" id="again">Try again</button><button id="menuBtn">Menu</button></div>`; finish();
}
function finish() { perf.stash(); G.mode = 'result'; input.enabled = false; $('hud').hidden = true; show('result'); $('again').onclick = () => tapGo(() => enter(G.li)); $('menuBtn').onclick = () => tapGo(toTitle); }

// ----------------------------------------------------------------- menus
const SECTIONS = ['title', 'levels', 'how', 'settings', 'locker', 'trainer', 'result', 'clip', 'paused'];
function show(id) { for (const s of SECTIONS) $(s).hidden = s !== id; G.screen = id; }
function wipe(f) { const w = $('wipe'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); G.mode = G.mode === 'play' ? 'wait' : G.mode; setTimeout(f, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 330); }
function tapGo(f) { if (G.busy) return; G.busy = true; snd.unlock(); snd.tap(); wipe(() => { G.busy = false; f(); }); }
function toTitle() { perf.stash(); $('hud').hidden = true; $('fresh').hidden = !Locker.earned(save.seen, won(), save).length; titleScene(); show('title'); $('play').textContent = Object.keys(save.best).length ? `Play level ${Progress.onward(save) + 1}` : 'Play'; }
const TINT = { day: 0x1a8fe6, dawn: 0xe0705a, dusk: 0xd9486e, night: 0x33209c, rain: 0x3f6f9c, storm: 0x2b3a78, snow: 0x3a8fc9, frost: 0x2f55b0, dome: 0x0a7f8c, final: 0xc2358c };
function levelGrid(ch = 0) { // one chapter at a time
  const C = CHAPTERS[ch], N = CHAPTERS.length, ten = LEVELS.slice(ch * 10, ch * 10 + 10).map((l, k) => [l, ch * 10 + k]), has = ten.reduce((a, [, i]) => a + (save.best[i] ? medalFor(i, save.best[i]) : 0), 0);
  $('chapName').innerHTML = `<b>${C.name}</b><small>${C.blurb}</small><i><span class="med m3"></span>${has} / ${ten.length * 3}</i>`;
  $('dots').innerHTML = CHAPTERS.map((c, k) => { const from = k * 10, opened = LEVELS.slice(from, from + 10).some((_, j) => Progress.isOpen(save, from + j)); return `<button data-c="${k}" aria-label="Levels ${from + 1} to ${from + 10}: ${c.name}" aria-pressed="${k === ch}" class="${opened ? '' : 'dim'}">${from + 1}</button>`; }).join('');
  $('grid').innerHTML = ten.map(([l, i]) => { const open = Progress.isOpen(save, i), b = save.best[i], m = b ? medalFor(i, b) : 0; return `<button data-l="${i}" ${open ? '' : 'disabled'} style="--c:${css(TINT[l.look])}"><b>${i + 1}</b>${l.name}<small>${b ? `<span class="med m${m}"></span>${b.toLocaleString()}` : open ? l.blurb : 'Locked'}</small></button>`; }).join('');
  $('chapL').disabled = !ch; $('chapR').disabled = ch === N - 1; $('chapL').onclick = () => { snd.tap(); levelGrid(ch - 1); }; $('chapR').onclick = () => { snd.tap(); levelGrid(ch + 1); };
  for (const b of $('dots').children) b.onclick = () => { snd.tap(); levelGrid(+b.dataset.c); };
  for (const b of $('grid').children) b.onclick = () => tapGo(() => enter(+b.dataset.l));
}
$('howBody').innerHTML = [
  ['Tap the sides', 'Tap or hold the left or right side of the screen to steer. Hold the middle to sprint. Swipe up anywhere to hurdle, down to slide. Juke with the buttons in the corners.', ''],
  ['One thumb', 'With Tap sides to steer turned off in Settings, and the phone upright. Drag anywhere to steer and push up to sprint. Flick left or right to juke, up to hurdle, down to slide. A tap spins him round. The rest are buttons along the bottom.', ''],
  ['Tilt', 'Turn it on in Settings. Tip the phone to steer and hold a thumb anywhere to sprint. Swipe left or right to juke, up to hurdle, down to slide.', ''],
  ['Two thumbs', 'With Tap sides to steer turned off in Settings, and the phone sideways. Steer and sprint with the left, and use the buttons on the right.', 'A D steer, W sprints'],
  ['Sprint', 'The faster you go, the harder it is to change direction. Ease off before you cut.', ''],
  ['Stamina', 'Sprinting and every move but the truck use it up. Empty it and you must get your breath back before you can do either.', ''],
  ['The chase', 'Beaten defenders get up and come after you. A steady run just holds them off. Arrows point at them and grow as they close in. When one flashes, he is about to dive: juke, spin or sprint.', ''],
  ['Steering', 'A quick lean is a swerve. Hold it and he keeps turning, as far round as you like. Let go and he runs straight on, whichever way that is. The pointer at the top shows the end zone when you are facing away from it. With the thumb stick, pull down to run back toward you.', 'A D, S'],
  ['Juke', 'Gets him to one side in a hurry. He picks the move himself: a cut, a jump cut, a shoulder fake, a crossover or a spin. They all work equally well. Wait for the ring under a defender, then go.', 'Q or E'],
  ['Cut it fine', 'Leave a move to the very last moment and time stands still. You get double points and twice the truck power, if you live.', ''],
  ['Teamwork', 'From level 26 they talk to each other. A trap herds you to one side, where a second man is waiting: cut back inside early. High and low means two in a row, so do not spend everything on the first.', ''],
  ['Locker room', 'Every medal counts towards new kits, helmets, celebrations and jukes. They change how you look, never how well you play.', ''],
  ['Replays', 'Tap Save clip during a replay to film it. After a touchdown, tap Watch it back.', ''],
  ['Break free', 'When someone has hold of you, tap anywhere on the screen, as fast as you can. Each tap is a shove, and a few throw him off. Giants take more, and a sore arm shoves weaker. Fighting back also keeps you on your feet for longer.', 'any key'],
  ['Hurdle', 'Over obstacles, and over blue-helmet divers.', 'Space'],
  ['Slide', 'Goes under high tacklers and hurdles, and takes the legs from anyone standing. Blue helmets are already down there waiting.', 'C'],
  ['Stiff arm', 'Shoves off one upright defender. Useless against divers, risky on linemen.', 'F'],
  ['Truck', 'Fills as you beat people. Run straight through anyone for a second and a half.', 'T'],
  ['Showboat', 'Hold it for points. It slows you down and winds them up. Get caught and the points are gone.', 'V'],
  ['Injuries', 'Hits land where they land. A bad leg makes you limp and weakens cuts off it. A broken arm flaps about and cannot stiff-arm. Sore ribs cost you wind. Every one of them comes off his health too.', ''],
  ['Health', 'Tackles take health off him, and the harder the hit the more it takes. He goes into the next level in the shape he left the last one, a little better for a night of sleep. Score untouched and his worst injury is seen to for free. Health left when you score is worth points.', ''],
  ['Trainer and purse', 'What you score goes into your purse as well: all of it the first time or for a new best, half of it otherwise. Between levels the trainer sells health back out of the purse. When there is nothing left he is carried off, and the hospital sends a bill for the lot. It never takes more than half of what you have.', ''],
  ['Red ground', 'Some levels have red ground that narrows the field, bends it, or splits it in two. Set foot in it and you are out of bounds, but you can hurdle a corner of it.', ''],
  ['Panels', 'Painted panels pay what they say, times your multiplier, and add one to it. The big ones are never in a comfortable place.', ''],
  ['Touchdown', 'Get the ball over the goal line to clear the level. Falling or sliding over the goal line counts, even if it is only the ball in his hands, and the middle of the end zone pays most.', ''],
].map(([h, t, k]) => `<p><b>${h}</b>${t}${k ? ` <kbd>${k}</kbd>` : ''}</p>`).join('');
const OPTS = [['sound', 'Sound'], ['tilt', 'Tilt to steer'], ['sides', 'Tap sides to steer'], ['replays', 'Tackle replays'], ['buzz', 'Vibration'], ['gore', 'Cartoon gore'], ['blur', 'Motion blur'], ['all', 'Open every level']], GFX = { high: 'High', medium: 'Medium', low: 'Low' };
// ---- how well it runs: always being recorded, exported from here
async function exportReport() { const t = perf.text(), P = window.Phone; return P?.report ? (P.report(perf.name, t) ? 'Saved in Downloads, in the GridBlocked folder.' : 'It could not be saved.') : (await Reel.download(new Blob([t], { type: 'text/plain' }), perf.name)) || 'Look in your downloads.'; }
function runTest() { G.runs = (G.runs || 0) + 1; G.bench = { i: -1, t: 0 }; G.bot = pilot; leg(); }
function leg() {
  const B = G.bench; if (++B.i >= LEGS.length) return endTest(); const { q, li, without } = LEGS[B.i]; B.t = 0; B.without = without; view.quality = q; startLevel(li); if (without) view.without(without); G.intro = 1; // no flight over the field
}
function endTest(early) {
  const n = G.runs; G.bench = null; G.bot = null; view.quality = save.gfx; input.reset(); $('hud').classList.remove('test'); if (early) return toTitle();
  const T = perf.bench = perf.table().filter((q) => q.scene.startsWith(`Test ${n}:`)); perf.cost = perf.costs(n); const slow = T.filter((q) => q.fps < 57); perf.stash(); titleScene(); $('hud').hidden = true;
  $('result').innerHTML = `<h2>Speed test</h2><table><tr><th></th><th>Frames a second</th><th>Slowest 1 in 100</th></tr>${T.map((q) => `<tr><td>${q.scene.replace(/^.*: L(\d+)/, 'Level $1,')}</td><td>${q.fps}</td><td>${q.low1}</td></tr>`).join('')}</table><p>${slow.length ? 'Sixty is the aim. Anything well under it will look less smooth.' : 'Smooth all the way through.'}</p><p id="perfNote"></p><div class="row"><button class="go" id="again">Export report</button><button id="menuBtn">Menu</button></div>`;
  $('again').onclick = async () => { snd.tap(); $('perfNote').textContent = await exportReport(); }; $('menuBtn').onclick = () => tapGo(toTitle); show('result');
}
function settings(note) {
  $('setBody').innerHTML = OPTS.map(([k, n]) => `<button data-k="${k}" aria-pressed="${save[k]}">${n}<i>${save[k] ? 'On' : 'Off'}</i></button>`).join('') + `<button data-k="gfx">Graphics<i>${GFX[save.gfx]}</i></button>` + '<p>With tilt on, tip the phone like a steering wheel and swipe for moves. However you are holding it at the hike counts as straight ahead.</p><p>With tilt off, tap or hold a side of the screen to steer, hold the middle to sprint, and swipe up or down to hurdle or slide. Turn off Tap sides to steer to drag your thumb instead.</p>' + `<h3>Performance</h3><button data-k="meter" aria-pressed="${save.meter}">Show frame rate<i>${save.meter ? 'On' : 'Off'}</i></button><button data-x="test">Speed test<i>2 minutes</i></button><button data-x="export">Export report<i>${perf.empty ? 'Play first' : 'Ready'}</i></button><p id="perfNote">${note || 'While you play, the game records its speed, processor and graphics load, heat, battery and memory. Nothing leaves your phone unless you export it and send it to somebody.'}</p>`;
  for (const b of $('setBody').querySelectorAll('button')) b.onclick = async () => { const k = b.dataset.k; if (b.dataset.x) { snd.tap(); if (b.dataset.x === 'test') return tapGo(runTest); return settings(perf.empty ? 'Nothing to export yet. Play a level or run the speed test first.' : await exportReport()); } if (k === 'gfx') { const q = Object.keys(GFX); view.quality = save.gfx = q[(q.indexOf(save.gfx) + 1) % q.length]; titleScene(); } else save[k] = !save[k]; if (k === 'blur') view.blur = save.blur; if (k === 'buzz') { hap.on = save.buzz; feel('slam', 1); } if (k === 'sound') { snd.unlock(); snd.mute(!save.sound); } if (k === 'gore') { view.gore = save.gore; view.hose(); } if (k === 'sides') input.taps = save.sides; if (k === 'tilt') { input.tiltOn = save.tilt; try { if (save.tilt) await window.DeviceOrientationEvent?.requestPermission?.(); } catch {} } store(); tell(); snd.tap(); settings(); };
}
// ---- the locker room: tap to wear it, tap a locked one to try it on
const ALL = 1e4; // more medals than there are: for trying on what is still locked
function locker(tab = G.tab || 'you') {
  G.tab = tab; const n = won(), wear = (o = {}) => view.paint(G.world, 'violet', Locker.dress({ ...save, ...(tab === 'helmet' ? { outfit: 'football' } : tab === 'you' ? { outfit: 'soccer', tint: save.outfit === 'football' ? save.kit : save.tint } : {}), ...o }, tab === 'you' || o.kit || o.tint || o.helmet || o.outfit ? ALL : n)), hex = css; $('purse').innerHTML = `<span class="med m3"></span>${n} / ${LEVELS.length * 3}`;
  $('tabs').innerHTML = Object.entries({ you: 'You', outfit: 'Outfits', kit: 'Kits', helmet: 'Helmets', party: 'Party', moves: 'Jukes' }).map(([k, t]) => `<button data-t="${k}" aria-pressed="${k === tab}">${t}</button>`).join('');
  for (const b of $('tabs').children) b.onclick = () => { snd.tap(); G.world.demo = null; G.near = false; locker(b.dataset.t); };
  $('rack').className = tab === 'you' ? 'you' : ''; if (tab === 'you') { you(wear); return; }
  const suit = Locker.dress(save, n).fit, key = tab === 'kit' && suit ? 'tint' : tab, mine = Locker.moveset(save, n), list = key === 'tint' ? [{ id: 'own', name: 'Its own', need: 0 }, ...Locker.KITS] : tab === 'party' ? [{ id: 'mix', name: 'Mix it up', need: 0 }, ...Locker.PARTIES.map((o) => ({ ...o, name: PARTY[o.id].name }))] : Locker.SHELVES[tab];
  $('rack').innerHTML = list.map((o) => { const shut = !Locker.has(save, tab, o, n), on = !shut && (tab === 'moves' ? mine.includes(o.id) : save[key] === o.id), k = tab === 'kit' ? Locker.dress({ outfit: save.outfit, tint: o.id, kit: o.id }, ALL) : tab === 'helmet' ? Locker.dress({ ...save, helmet: o.id }, ALL) : null; return `<button data-i="${o.id}" class="${shut ? 'shut' : on ? 'on' : ''}">${k ? `<span class="sw ${tab === 'helmet' ? 'round' : ''}" style="--a:${hex(tab === 'kit' ? k.jersey : k.helmet)};--b:${hex(tab === 'kit' ? k.pants : k.stripe)}"></span>` : ''}<span>${o.name}<small>${shut ? `${o.need} medals` : on ? (tab === 'moves' ? 'In use' : 'Wearing it').replace('Wearing it', tab === 'party' ? 'Chosen' : 'Wearing it') : tab === 'moves' ? 'Switched off' : ''}</small></span></button>`; }).join('');
  if (G.fitted !== tab) { G.fitted = tab; wear(); }
  $('note').textContent = { outfit: 'Tap a locked one to try it on. Kits gives an outfit other colours.', kit: suit ? 'Colours for the outfit he has on.' : 'Win medals by scoring well on each level. Tap a locked one to try it on.', helmet: 'Helmets go with the football outfit. Tap a locked one to try it on.', party: 'What he does when he scores.', moves: 'He picks from these each time you juke. They all work equally well.' }[tab];
  for (const b of $('rack').children) b.onclick = () => {
    const id = b.dataset.i, o = list.find((q) => q.id === id), shut = !Locker.has(save, tab, o, n); snd.tap();
    if (tab === 'moves' && !shut) { const off = new Set(save.off); if (off.has(id)) off.delete(id); else if (mine.length > 2) off.add(id); save.off = [...off]; } else if (!shut) save[key] = id;
    if (!shut) { store(); locker(tab); } const q = [...$('rack').children].find((e) => e.dataset.i === id); for (const e of $('rack').children) e.classList.toggle('try', shut && e === q); if (shut) $('note').textContent = `${o.need - n} more ${o.need - n > 1 ? 'medals' : 'medal'} to unlock this.`;
    if (tab === 'kit' || tab === 'helmet' || tab === 'outfit') wear({ [key]: id }); else if (id === 'mix') G.world.demo = null; else { const w = G.world; w.demo = { t: 0, move: tab === 'moves' ? id : null }; if (tab === 'party') w.party = PARTY[id]; }
  };
}
// Who he, or she, is. Helmet off, so there is something to see.
function you(wear) {
  if (G.fitted !== 'you') { G.fitted = 'you'; wear(); } const me = { ...ME, ...save.me };
  $('rack').innerHTML = PANEL.map((o) => `<div class="opt" role="group" aria-label="${o.name}"><b>${o.name}</b><div class="${o.swatch ? 'dots' : 'chips'}">${(o.swatch || o.list).map((v, i) => `<button data-o="${o.id}" data-v="${i}" aria-pressed="${me[o.id] === i}" ${o.swatch ? `aria-label="${o.name} ${i + 1}" style="--a:${css(v)}"` : ''}>${o.swatch ? '' : v}</button>`).join('')}</div></div>`).join('') + '<button id="chance">Surprise me</button>';
  $('note').textContent = save.outfit === 'football' ? 'Looks only. In a game the helmet covers most of the hair.' : 'Looks only: nothing here changes how you play.';
  const put = (m) => { save.me = m; store(); const y = $('rack').scrollTop; wear(); you(wear); $('rack').scrollTop = y; };
  for (const b of $('rack').querySelectorAll('[data-o]')) b.onclick = () => { snd.tap(); const o = PANEL.find((q) => q.id === b.dataset.o); G.near = !!o.near; put({ ...me, ...(o.id === 'body' ? { beard: +b.dataset.v ? 0 : ME.beard } : {}), [o.id]: +b.dataset.v }); };
  $('chance').onclick = () => { snd.tap(); G.near = false; put(anyone()); };
}
$('kitroom').onclick = () => { snd.unlock(); snd.tap(); save.seen = won(); store(); G.fitted = null; G.near = false; $('fresh').hidden = true; G.world.player.look = 0; locker(); show('locker'); G.cut = true; };
function leaveLocker() { G.world.demo = null; view.paint(G.world, 'violet', Locker.dress(save, won())); show('title'); G.cut = true; }
$('play').onclick = () => tapGo(() => enter(Progress.onward(save)));
$('pick').onclick = () => { snd.unlock(); snd.tap(); levelGrid(Math.floor(Progress.onward(save) / 10)); show('levels'); };
$('help').onclick = () => { snd.unlock(); snd.tap(); show('how'); };
$('opts').onclick = () => { snd.unlock(); snd.tap(); settings(); show('settings'); };
for (const b of document.querySelectorAll('.back')) b.onclick = () => { snd.tap(); G.screen === 'locker' ? leaveLocker() : show('title'); };
function pause() { if (G.bench) return endTest(true); if (G.mode !== 'play' && G.mode !== 'replay') return; perf.stash(); if (G.clip) { const c = G.clip; G.clip = null; c.stop(); $('hud').classList.remove('rec'); $('skipNote').textContent = 'tap to skip'; } /* a recording cannot be paused */ G.from = G.mode; G.mode = 'paused'; G.still = 0; hap.stop(); input.enabled = false; input.reset(); show('paused'); snd.suspend(true); }
function resume() { if (G.mode !== 'paused') return; G.mode = G.from; input.enabled = true; input.recentre(); /* the phone has been put down and picked up again */ show(null); snd.suspend(false); last = performance.now(); }
$('pauseBtn').onclick = pause; $('resume').onclick = resume; $('restart').onclick = () => { snd.suspend(false); tapGo(() => startLevel(G.li)); }; $('quit').onclick = () => { snd.suspend(false); tapGo(toTitle); };
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') G.mode === 'paused' ? resume() : pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); perf.stash(); snd.suspend(true); } else if (G.mode !== 'paused') snd.suspend(false); });
// Android back button: returns true when the game used it.
window.onAndroidBack = () => { if (G.mode === 'play' || G.mode === 'replay') { pause(); return true; } if (G.mode === 'paused') { resume(); return true; } if (G.screen === 'clip') { closeClip(); return true; } if (G.screen === 'locker') { leaveLocker(); return true; } if (G.screen && G.screen !== 'title') { G.screen === 'result' ? tapGo(toTitle) : show('title'); return true; } return false; };
addEventListener('resize', () => { view.resize(); G.cut = true; G.still = 0; });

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
  w.eye = [v.camPos.x, v.camPos.z];
  if (w.state === 'down' && G.tale) { const an = G.camYaw + G.taleAn + (still ? 0 : w.stateT * 0.1 * Math.sign(G.taleAn)), d = P ? 4.6 : 4; v.camPos.set(x - Math.sin(an) * d, 1.45, z + Math.cos(an) * d); v.camAt.set(x, 0.72, z); v.fov = 54; v.rush = 0; v.roll = 0; G.cut = false; return; }
  if (w.state === 'td') { const k = ease(9), t = Math.min(1, w.stateT / 1.15), an = Math.PI * 0.86 * t * t * (3 - 2 * t); v.camPos.set(lerp(v.camPos.x, x + Math.sin(an) * 5, k), lerp(v.camPos.y, 2.75 - t * 1.2, k), lerp(v.camPos.z, z + Math.cos(an) * 5, k)); v.camAt.set(x, 1.1, z - 5 * (1 - t)); v.fov = 58; } else {
    const beat = still || p.y > 0.02 || p.move === 'slide' || down ? 0 : Math.cos(2 * p.phase) * (0.012 + 0.03 * R); // the camera takes each footfall too
    v.camPos.set(G.sx * 0.95 - Math.sin(a) * D, lerp(v.camPos.y, H + (y - 0.95) * 0.25 - beat, ease(14)), G.sz + Math.cos(a) * D);
    v.camAt.set(G.sx + Math.sin(a) * 10, aim, G.sz - Math.cos(a) * 10); v.fov = fov;
    v.roll = still ? 0 : lerp(v.roll || 0, -0.075 * swing - 0.015 * p.viewV - 0.006 * p.lat + 0.006 * R * Math.sin(p.phase), ease(7));
  }
  v.rush = still || down ? 0 : R; v.seeThroughFrom = D * 0.72;
  G.cut = false;
};
const lockerCam = (v, dt) => {
  const t = v.time, p = G.world.player, tab = G.tab, D = G.world.demo, head = tab === 'helmet' || (tab === 'you' && G.near), a = Math.PI + (D ? 0.35 : Math.sin(t * 0.5) * (tab === 'you' ? 1 : 0.75)), P = v.portrait, k = G.cut ? 1 : 1 - Math.exp(-6 * dt), fov = head ? 40 : 46;
  // tall: how many metres of him must fit in the part of the screen the shelf leaves clear, which is `part` of it, centred `up` from the middle
  const tall = head ? 0.62 : tab === 'party' && D ? 3.1 : 2.15, mid = head ? 1.62 : tall / 2 - 0.05, part = P ? 0.37 : 0.72, up = P ? 0.21 : -0.04, H = tall / part, d = H / 2 / Math.tan(fov * Math.PI / 360), side = P ? 0 : H * v.cam.aspect * 0.25, rx = Math.cos(a) * side, rz = -Math.sin(a) * side; // right as the camera sees it
  const cx = p.x * 0.4 + rx, cz = p.z + rz; v.camPos.set(lerp(v.camPos.x, cx + Math.sin(a) * d, k), lerp(v.camPos.y, Math.max(0.5, mid + (head ? 0.05 : 0.1)), k), lerp(v.camPos.z, cz + Math.cos(a) * d, k)); v.camAt.set(lerp(v.camAt.x, cx, k), lerp(v.camAt.y, mid - up * H, k), lerp(v.camAt.z, cz, k)); v.fov = fov; if (G.cut) v.cam.fov = v.fov + 0.05; G.cut = false;
};
const titleCam = (v) => { const t = v.time; if (v.portrait) { v.camPos.set(0.5 + Math.sin(t * 0.3) * 0.4, 1.0, -2.9); v.camAt.set(0, 0.35, 1.5); v.fov = 62; } else { v.camPos.set(-0.75 + Math.sin(t * 0.3) * 0.3, 1.05, -2.35); v.camAt.set(0.95, 1.2, 1.5); v.fov = 48; } };

// ------------------------------------------------------------------- hud
// Arrows for men closing in from behind: they sit on the side he is coming from,
// point at him, and grow as he gets nearer.
const ARROWS = Array.from({ length: 4 }, () => { const b = document.createElement('b'); b.hidden = true; b.innerHTML = '<svg viewBox="0 0 88 88"><path d="M44 84L8 44h20V8q0-4 4-4h24q4 0 4 4v36h20z"/></svg>'; $('arrows').append(b); return b; });
function arrows(w) {
  const p = w.player, a = G.camYaw, on = [];
  if (w.state === 'live' && !p.body.limp) for (const d of w.defenders) {
    if (d.body.limp || w.grips.some((g) => g.d === d) || !(d.hunting || (w.ahead(d) < -0.5 && (d.st === 'dive' || d.st === 'wrap' || d.st === 'commit')))) continue;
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
  set('s', Math.round(w.score + w.showPts), (v) => ($('score').textContent = v.toLocaleString()));
  set('c', w.combo, (v) => ($('combo').textContent = v > 1 ? `x${v}` : ''));
  const y = w.state === 'td' ? 100 : Math.round(w.yards * 2) / 2; set('y', y, (v) => { $('prog').style.width = $('runner').style.left = v + '%'; $('where').textContent = v >= 100 ? 'Touchdown' : `${Math.ceil(100 - v)} to go`; });
  set('st', Math.round(p.stamina * 50), (v) => ($('stam').style.width = v * 2 + '%')); set('g', !!p.gassed, (v) => { $('stam').parentElement.classList.toggle('gas', v); $('pad').classList.toggle('tired', v); });
  set('pw', Math.round(w.power * 50), (v) => { $('pow').style.width = v * 2 + '%'; }); set('tk', w.power >= 1, (v) => (document.querySelector('.tk').hidden = !v));
  // facing away from the end zone, a pointer to it
  const lost = w.state === 'live' && !p.body.limp && Math.cos(G.camYaw) < (S.bk ? 0.72 : 0.6); set('bk', lost, (v) => ($('back').hidden = !v)); if (lost) set('bt', Math.round(-G.camYaw * 180 / Math.PI), (v) => ($('back').firstElementChild.style.transform = `rotate(${v}deg)`));
  // somebody has hold of him: the buttons make way, and the whole screen is one to hammer
  const held = w.state === 'live' && !p.body.limp && w.grips.length > 0, k = held ? Math.max(...w.grips.map((g) => g.d.loose || 0)) : 0;
  set('held', held, (v) => { input.grabbed(v); $('hud').classList.toggle('held', v); $('grab').hidden = !v; if (v) $('grab').firstElementChild.textContent = touchy() ? 'Tap anywhere!' : 'Hammer any key!'; }); set('loose', Math.round(k * 20), (v) => $('grab').style.setProperty('--k', v * 5 + '%'));
  arrows(w);
  { const h = w.state === 'down' || w.state === 'oob' ? Math.max(0, Math.round(hp(w.injuries))) : shown(hp(w.injuries)); set('hp', h, (v) => { const e = $('life'); e.className = tone(v); e.children[0].style.width = e.children[2].style.width = v + '%'; e.children[1].textContent = v; }); }
  for (const k in w.injuries) set(k, grade(w.injuries[k]), (v) => $('b-' + k).setAttribute('class', 'g' + v));
  set('arm', w.canStiff(-1) || w.canStiff(1), (v) => document.querySelector('.md').classList.toggle('no', !v));
}

// ------------------------------------------------------------------ loop
let last = performance.now();
const COVERS = new Set(['levels', 'how', 'settings']), pace = { n: 0, late: 0 };
const NOTED = new Set(['tackled', 'td', 'truck', 'stiffed', 'swept', 'shove', 'shovedOff', 'breakFree', 'grab', 'nick', 'injury', 'snap', 'call']); // worth having beside a slow moment
const stat = { mode: 'menu', calls: 0, tris: 0, scale: 1, men: 0 };
function where() { // which stretch of the report this frame belongs to
  const B = G.bench, li = G.li + 1; if (B) return B.t < 1 ? 'Test warm-up' : B.without ? `Cost ${G.runs}: ${B.without}` : `Test ${G.runs}: L${li} ${view.grade}`;
  return G.mode === 'play' ? `L${li} ${view.grade}` : G.mode === 'replay' ? `L${li} ${view.grade} replay` : 'Menus';
}
function frame(now) {
  requestAnimationFrame(frame); perf.beat(now);
  // On a fast screen a steady 60 looks better than an uneven 100. Judged by the time since the last picture and nothing else, so a missed beat cannot upset it.
  const busy = G.mode === 'play' || G.mode === 'replay' || G.mode === 'wait', beat = G.bench?.without ? 0 : busy ? 10.4 : 20; if (now - last < beat) return;
  if (COVERS.has(G.screen) || (G.mode === 'paused' && (G.still = (G.still || 0) + 1) > 4)) { last = now; return perf.skip(); } // nothing to see, or nothing moving: let the phone cool
  const dt = now - last, real = Math.min(0.05, dt / 1000); last = now; if (document.hidden || G.manual) return perf.skip();
  const t = performance.now(); tick(real);
  const I = view.r.info.render, w = G.world; stat.mode = G.mode === 'play' || G.mode === 'replay' ? G.mode : 'menu'; stat.calls = I.calls; stat.tris = I.triangles; stat.scale = view.ratio; stat.men = 0; for (const d of w.defenders) if (!d.body.limp) stat.men++;
  perf.scene(where()); perf.frame(dt, performance.now() - t, G.simMs, stat); if (perf.line !== G.line) $('perf').textContent = save.meter ? G.line = perf.line : ''; $('perf').hidden = !save.meter || stat.mode === 'menu';
  if (G.bench && G.mode === 'play' && (G.bench.t += Math.min(1, dt / 1000)) > LEGS[G.bench.i].secs + 1) return leg(); // real seconds, however slow the phone
  // Too many late pictures in the last few seconds: give a little sharpness away, sooner if the phone says it is hot.
  if (G.mode === 'play' && !G.bench && w.state === 'live') { pace.n++; if (dt > 20) pace.late++; if (pace.n >= 200) { if (pace.late > pace.n * (perf.hot > 1 ? 0.06 : 0.1) && view.ease()) perf.mark('graphics eased', Math.round(view.ratio * 100) / 100); pace.n = pace.late = 0; } }
}
// Everything stops for a blink when he does the hitting, and the man who was hit shivers. Slow motion is kept for a dodge at the last instant and for the tackle that ends it.
function freeze(secs, d) { G.stop = Math.max(G.stop || 0, secs); G.jar = d ? { i: 1 + G.world.defenders.indexOf(d), n: 0 } : null; }
function shiver(w) { const o = G.jar.i * 45, a = (G.jar.n++ % 2 ? -1 : 1) * 0.035 * Math.min(1, G.stop / 0.03), p = w.player, x = Math.cos(p.yaw) * a, z = Math.sin(p.yaw) * a; for (let i = 0; i < 45; i += 3) { G.snap[o + i] += x; G.snap[o + i + 2] += z; } }
function tick(real) {
  const w = G.world; let meta = { real, n: 1 + w.defenders.length, kinds: G.kinds, held: w.ball.held, hand: w.player.hand, power: w.player.move === 'truck' ? 1 : w.power >= 1 ? 0.45 : 0, injuries: Object.fromEntries(Object.keys(w.injuries).map((k) => [k, grade(w.injuries[k])])) }, cam = chase, fx = real;
  if (G.mode === 'play' || G.mode === 'title' || G.mode === 'wait' || G.mode === 'result') {
    if (G.stop > 0) { G.stop -= real; G.hold = true; } else G.hold = false;
    if (G.hold) { /* frozen */ } else if (G.slow > 0) G.slow -= real; else G.scale = lerp(G.scale, 1, 1 - Math.exp(-8 * real));
    const pace = G.hold ? 0 : G.scale; G.acc += real * pace; fx = real * pace; let inp = input.enabled && G.mode === 'play' ? (G.bot ? G.bot(w) : input.read()) : { steer: 0 };
    if (G.go) { inp.go = true; G.go = false; }
    if (G.mode === 'play' && w.state === 'ready' && G.intro < 1) G.intro = Math.min(1, G.intro + real / 2.6);
    const began = performance.now(); while (G.acc >= DT) {
      G.acc -= DT; w.step(inp); inp.act = null; inp.go = false;
      if (w.state !== 'ready' && ++G.tick % 2 === 0 && G.mode === 'play' && !(w.state !== 'live' && w.stateT > 1.6)) G.tape.push(w); // what comes after is not for the replay
      if (w.player.move === 'slide' && G.tick % 6 === 0 && G.mode === 'play' && !G.blind) view.burst(w.player.x, 0.06, w.player.z - 0.6, { n: 7, v: 2.6, r: 0.02, cols: LOOKS[w.level.look].weather === 'snow' ? [0xffffff, 0xcfe6fb] : [0x3a9a3d, 0x8a5a36, 0x62d65a], life: 0.5, up: 1.4 });
      for (const e of w.events) { if (e.type === 'tackled') G.hitCount = G.tape.count; if (NOTED.has(e.type)) perf.mark(e.type); if (G.mode === 'play') handle(e, w); } w.events.length = 0;
    }
    G.simMs = performance.now() - began; meta.verge = w.route && w.state === 'live' ? clamp(1.15 - w.room(w.player.x, w.player.z) / 2.4, 0, 1) : 0;
    capture(w, G.snap, DT - G.acc); if (G.hold && G.jar) shiver(w);
    meta.threats = w.state === 'ready' && G.mode === 'play' && G.intro < 1 ? w.defenders.map((d, i) => ({ i: i + 1, x: d.x, z: d.z, low: d.T.low, u: 0 })) : G.mode === 'play' && w.state === 'live' && !w.player.body.limp ? w.defenders.flatMap((d, i) => ((d.st === 'commit' || d.st === 'dive' || d.st === 'wrap') && !d.judged ? [{ i: i + 1, x: d.x, z: d.z, low: d.T.low, u: d.commitT }] : [])) : [];
    if (G.pend && (G.pend.t -= real) <= 0) { const f = G.pend.f; G.pend = null; f(); }
    if (G.mode === 'play') hud(w);
    if (G.mode === 'play' && w.state === 'live' && w.grips.length && !w.player.body.limp && (G.strain -= real) <= 0) { G.strain = 0.2; feel('strain', 1 - w.player.balance); } // you can feel him pulling you down
  } else if (G.mode === 'replay') {
    const R = G.rep; fx = R.step(real); if (fx === null) { endReplay(); fx = 0; } else {
      if (R.cut) { view.fxClear(); if (!G.clip) $('angle').textContent = R.name; }
      Object.assign(meta, R.tape.read(R.t, G.snap)); cam = R.camera;
      view.mk.count = Math.min(view.mkN, R.td || R.t >= R.hit ? view.mkI : G.marked); // the hole he made is not there until he makes it
      if (R.thump && !R.crash && Math.min(G.snap[J.CHEST * 3 + 1], G.snap[J.PELVIS * 3 + 1]) < 0.3) { R.crash = true; snd.crash(0.8); feel('land', 0.5); }
      if (!R.thump && !R.td && R.t >= R.hit) { R.thump = true; snd.slam(0.7); feel('slam', 0.4); view.shake = 0.12; const s = G.snap, i = J.CHEST * 3; view.pow(s[i], s[i + 1], s[i + 2], 0.6); view.blood(s[i], s[i + 1], s[i + 2], 34, 5); view.teeth(s[i], s[i + 1] + 0.35, s[i + 2], 8); snd.squelch(); }
    }
  } else fx = 0;
  if (G.mode === 'title') cam = G.screen === 'locker' ? lockerCam : titleCam;
  if (w.demo) { w.demo.t += real; if (!w.demo.move && w.demo.t > 3.4) w.demo.t = 0; }
  if (G.cam) cam = G.cam;
  if (cam !== chase && cam !== G.rep?.camera) { view.roll = 0; view.rush = 0; }
  view.focus = Math.max(0, (view.focus || 0) - real * (G.slow > 0 ? 0.5 : 3));
  G.hype = Math.max(0, (G.hype || 0) - real * 0.5); const base = G.mode === 'title' ? 0.12 : w.state === 'td' ? 1 : 0.15 + 0.35 * w.yards / 100 + 0.35 * G.hype; view.uHype.value = lerp(view.uHype.value, base, Math.min(1, real * 4)); snd.hype(base); snd.rain(view.look?.weather === 'rain' && G.mode !== 'paused' ? 1 : 0); snd.girl = save.me?.body === 1; snd.slow = clamp(G.scale ?? 1, 0, 1); snd.breathe(G.mode !== 'play' ? 0 : w.state === 'live' ? (w.player.gassed ? 1 : 1 - w.player.stamina) : 0.7); snd.wind(G.mode === 'play' && w.state === 'live' && !w.player.body.limp ? clamp((Math.hypot(w.player.vx, w.player.vz) - 4) / 6, 0, 1) : 0);
  if (G.blind) { G.cut = true; return; }
  perf.gpuBegin(); view.frame(G.snap, meta, G.mode === 'paused' ? 0 : Math.max(fx, 0.0001), cam); if (G.bench?.without) view.shoot(); perf.gpuEnd();
  if (G.clip && G.mode === 'replay') G.clip.frame();
}
// Test hooks: `manual` stops the clock, `blind` skips drawing, `cam` replaces the camera. See tools/play.cjs.
G.view = view; G.input = input; G.perf = perf; G.hap = hap; G.runTest = runTest; G.tickOnce = tick; G.startLevel = startLevel; G.kickOff = kickOff; G.enter = enter; G.save = save;
// The phone took the graphics chip back and has now returned it: rebuild what lived there.
$('view').addEventListener('webglcontextrestored', () => { view.quality = save.gfx; view.setScene(G.world.level.look, G.world, G.world.level.venue, G.fans); });
G.simMs = 0; toTitle(); perf.mark('ready', Math.round(performance.now())); requestAnimationFrame(frame);
