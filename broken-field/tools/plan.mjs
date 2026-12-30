// The hundred levels as planned by hand: names, grounds, weather, opponents, what each chapter is made of, and how hard each one ought to be.
// tools/campaign.mjs fills in the drives and writes src/campaign.js.
// Each level: name | look | ground | opponents | one line about it | what to explain, drive by drive (~ for nothing) | anything it must have
const CH = (name, blurb, mix, shapes, text) => ({ name, blurb, mix, shapes, levels: text.trim().split('\n').map((l) => { const [n, look, venue, foe, line, tips = '', must = ''] = l.split('|').map((q) => q.trim()); return { name: n, look, venue, foe, blurb: line, tips: tips.split(' ').filter(Boolean).map((t) => (t === '~' ? null : t)), must: must.split(' ').filter(Boolean) }; }) });
export const PLAN = [
  CH('Hometown', 'Quiet streets, a dry field and slow defenders.', { solo: 4, pair: 3, cones: 2, hurdles: 2, diver: 2, fence: 1, trio: 1 }, { open: 1 }, `
    First steps | day | town | violet | Slow defenders and a dry field. Learn to juke. | juke sprint showboat | solo
    Early start | dawn | town | teal | Two of them at a time. | | pair
    Up and over | day | town | blue | Hurdles. Jump them. | jump | hurdles
    Loose change | dawn | town | violet | Painted panels pay. Run over them. | zone
    Leap day | day | town | teal | Defenders who dive at your ankles. | dive | diver
    Home by dark | dusk | town | plum | Mind the hurdles in the low sun. | | hurdles
    Fence hopping | day | town | blue | All the way across, with no gap to run through. | | fence
    Side streets | dawn | town | silver | A dive, then a tackle. Do not switch off. | | diver
    Local heroes | dusk | town | violet | Three at once. | | trio
    Homecoming | day | town | forest | The whole town has turned out. |`),
  CH('Summer camp', 'Bigger men, and less room to get round them.', { solo: 2, pair: 3, trio: 2, big: 3, bigs: 2, pocket: 1, coolers: 1, benches: 1, hurdles: 2, diver: 2, divers: 1, lowhigh: 1 }, { open: 3, funnel: 2, alley: 1 }, `
    Big friends | day | bowl | blue | Linemen, too big to run through. Usually. | spin | big
    The red line | day | bowl | teal | Red ground is out of bounds. | ~ red | @funnel
    Lunch break | day | town | violet | Coolers everywhere. Jump them. | | coolers
    Long shadows | dusk | bowl | silver | Two giants, side by side. | | bigs
    Truck stop | day | bowl | plum | Fill the meter, then run somebody over. | truck | big
    Second helping | dawn | bowl | blue | One goes low while his mate goes high. | | lowhigh
    Bench warmers | day | town | forest | Somebody left the benches out. | | benches
    Down the lane | dusk | bowl | teal | A long narrow lane, and they are in it. | | @alley
    Camp legends | dawn | bowl | violet | The gap in the middle is there for a reason. | | pocket
    Heavyweights | dusk | town | blue | The biggest men in the county. |`),
  CH('Obstacle course', 'More things to hit than grass to run on.', { solo: 1, pair: 3, trio: 1, big: 1, diver: 2, divers: 1, leap: 2, lowhigh: 1, walls: 2, gate: 2, dummies: 2, slalom: 2, benches: 1, coolers: 1, fence: 1, steps: 1 }, { open: 3, squeeze: 2, bend: 2, funnel: 1, alley: 1 }, `
    Mind the gap | day | bowl | violet | Walls, with one way through. | walls | walls
    Low clearance | dawn | bowl | silver | Slide under the ones who jump. | slide | leap
    Crash test | day | bowl | teal | Rows of dummies. They do not mind. | | dummies
    Running on fumes | dusk | bowl | plum | Moves cost stamina. Save some. | wind | trio
    Garden maze | day | town | forest | Left, then right, then left again. | | slalom
    Double act | dusk | bowl | blue | They have started working together. | team | pair
    The bottleneck | day | bowl | violet | Everybody through the middle. | | @squeeze
    Two at a time | dawn | bowl | teal | One hurdle, a breath, another hurdle. | | steps
    Safety inspection | dusk | bowl | silver | It has failed. | | gate
    Bumper course | day | bowl | violet | Walls, benches and tackle dummies in the way. |`),
  CH('Friday nights', 'Under the lights, with safeties who come at you like a train.', { solo: 1, pair: 3, trio: 1, missile: 3, snipers: 1, big: 1, bodyguard: 1, diver: 1, divers: 2, leap: 1, lowhigh: 1, hurdles: 1, dummies: 1, fence: 1, coolers: 1 }, { open: 3, funnel: 2, fork: 3, latefork: 1, bend: 1 }, `
    First whistle | night | town | teal | Red helmets come fast and cannot turn. | missile | missile
    Two ways home | night | town | blue | The field splits. The tight side pays. | ~ fork | @fork
    Night shift | night | bowl | silver | They do not get tired either. | | trio
    Headlights | night | town | plum | Two safeties, one after the other. | | snipers
    Moth to a lamp | night | bowl | forest | That big panel is in a bad place. | | missile
    Sunset strip | dusk | town | slate | A giant in front and a safety behind him. | | bodyguard
    Late decision | night | bowl | teal | It splits again just before the line. | | @latefork
    Blind side | night | town | violet | Look both ways. | | missile
    Extra time | night | bowl | blue | Everybody wants to go home. | | snipers
    Friday lights | night | town | teal | The night game everyone talks about. |`),
  CH('Mud season', 'It has not stopped raining for a week. Cut early, because you will slide.', { pair: 3, trio: 2, mud: 3, puddles: 2, diver: 2, divers: 1, big: 1, bigs: 1, missile: 2, leap: 2, bodyguard: 1, hurdles: 1, lowhigh: 1, stagger: 1 }, { open: 3, squeeze: 1, fork: 2, funnel: 1, hourglass: 1 }, `
    Bad forecast | rain | town | blue | Wet grass. Turn sooner than you think. | mud | mud
    Puddle jumpers | rain | bowl | forest | Mud all the way across. | | puddles
    Slip road | rain | town | plum | Nothing here goes in a straight line. | turn | @squeeze
    Wash day | rain | bowl | silver | The kit will never be the same. | | bigs
    Thunder alley | storm | town | slate | Lightning helps you see them. | | missile
    Soaked through | rain | bowl | violet | They come in a staircase. | | stagger
    The hourglass | rain | bowl | teal | Pinched twice, on opposite sides. | | @hourglass
    Boot sucker | rain | town | blue | Lift your feet. | | puddles
    Flood warning | storm | bowl | forest | Higher ground is a hundred yards away. | | mud
    Mud bowl | rain | bowl | blue | Driving rain. Every cut slides. |`),
  CH('Demolition', 'Bring a hard hat.', { pair: 3, trio: 2, sleds: 2, walls: 1, gate: 2, ambush: 2, dummies: 1, slalom: 2, fence: 1, steps: 1, benches: 1, bigs: 1, missile: 2, divers: 2, leap: 2, bodyguard: 1, pocket: 1 }, { open: 2, bend: 2, funnel: 2, chicane: 1, squeeze: 1 }, `
    Hard hats | dusk | bowl | violet | Blocking sleds, and men behind them. | | sleds
    Sharp left | day | bowl | slate | The way through moves in the middle. | | @chicane
    Wrecking crew | dawn | bowl | silver | They were hiding behind the wall. | | ambush
    Scrapyard | dusk | town | forest | One of everything. | | slalom
    Loose parts | day | bowl | plum | Things will come off. Possibly yours. | | benches
    No entry | night | bowl | teal | Walls, and nobody holding the door. | | gate
    Rubble run | dawn | bowl | blue | Twice over, then keep your eyes up. | | steps
    Handle with care | dusk | town | violet | Giants carrying heavy things. | | bodyguard
    Loud noises | night | bowl | silver | Stand well back. Then run at it. | | ambush
    Demolition | dusk | bowl | violet | More obstacles than grass. |`),
  CH('The big freeze', 'Snow, poor footing and fresh legs.', { pair: 2, trio: 3, stagger: 2, diver: 1, divers: 3, missile: 2, snipers: 1, blitz: 1, bigs: 2, line: 1, coolers: 1, hurdles: 1, bodyguard: 2, lowhigh: 2, leap: 1 }, { open: 3, funnel: 1, fork: 2, delta: 1, bend: 1 }, `
    First frost | snow | town | teal | It looks pretty. It is slippery. | | trio
    Cold feet | snow | bowl | blue | They dive further on snow. | | divers
    Three doors | snow | bowl | plum | Three ways through. Two are guarded. | | @delta
    Snowed under | frost | bowl | slate | A wall of very large men. | | line
    Black ice | frost | town | silver | No brakes. | | stagger
    Thin ice | snow | bowl | forest | Tread carefully, at full speed. | | blitz
    Polar route | frost | bowl | violet | The long way round is shorter. | | @fork
    Cabin fever | snow | town | teal | They have been indoors too long. | | bodyguard
    Avalanche | frost | bowl | blue | Once it starts, it does not stop. | | trio
    Whiteout | snow | bowl | blue | You can barely see the end zone. |`),
  CH('On the road', 'A different ground every time, and nobody is pleased to see you.', { pair: 1, trio: 3, stagger: 2, swarm: 1, divers: 2, missile: 1, pincer: 2, snipers: 1, blitz: 2, bigs: 1, line: 2, pocket: 1, gate: 1, ambush: 1, slalom: 1, fence: 1, leap: 2, bodyguard: 2, lowhigh: 1, sleds: 1 }, { open: 2, squeeze: 1, bend: 2, fork: 1, latefork: 1, hourglass: 1, chicane: 1, snake: 1 }, `
    Away day | day | bowl | slate | They come from both sides. | | pincer
    Coach trip | dawn | town | forest | Four across. Pick a gap. | | swarm
    Wrong turn | storm | bowl | plum | The field has its own ideas. | | @snake
    Night bus | night | town | silver | Everyone else is asleep. | | blitz
    Hostile crowd | dusk | bowl | violet | They are not cheering for you. | | line
    Detour | rain | bowl | teal | Straight on is not an option. | | @bend
    Lost luggage | day | town | blue | It is all over the field. | | slalom
    Cold welcome | frost | bowl | slate | A frosty reception. | | bigs
    Long way home | dusk | town | forest | Tired legs, fresh defenders. | | pincer
    Road warriors | storm | bowl | silver | Win here and nobody will laugh again. |`),
  CH('Under the roof', 'Indoors, and they have watched the film.', { trio: 3, stagger: 2, swarm: 2, divers: 3, pincer: 2, snipers: 2, blitz: 2, line: 2, bigs: 1, pocket: 1, gate: 1, ambush: 1, leap: 2, bodyguard: 2, sleds: 1, slalom: 1, steps: 1 }, { open: 2, snake: 2, squeeze: 1, hourglass: 1, delta: 1, chicane: 1, braid: 1 }, `
    Lights up | dome | dome | teal | No weather, no excuses. | | line
    Echo chamber | dome | dome | violet | You will hear them coming. | | blitz
    No windows | dome | dome | slate | No way out but forward. | | @snake
    Full house | dome | dome | plum | They have come to see you flattened. | | swarm
    Film study | dome | dome | blue | They know your favourite juke. | | snipers
    Scouting report | dome | dome | silver | Runs well. Bruises easily. | | pincer
    Marked man | dome | dome | forest | All eyes on number 22. | | @delta
    Bad blood | dome | dome | violet | This one is personal. | | line
    Nowhere to hide | dome | dome | slate | Every gap has somebody in it. | | stagger
    Rivalry week | dome | dome | teal | They have waited all year for this. |`),
  CH('The championship', 'Ten games. Win them all.', { trio: 3, stagger: 2, swarm: 3, divers: 3, pincer: 3, snipers: 2, blitz: 3, line: 3, bigs: 1, pocket: 2, ambush: 1, leap: 3, bodyguard: 3, fence: 1, steps: 1 }, { open: 1, snake: 2, bend: 1, braid: 2, hourglass: 2, chicane: 1, delta: 1 }, `
    Qualifier | final | arena | slate | The easy one. Relatively. | | blitz
    Knockout | dome | dome | plum | Lose and it is over. | | swarm
    Quarter final | final | arena | forest | Eight teams left. | | line
    Cold front | frost | bowl | blue | An outdoor final, in January. | | pincer
    Sudden death | final | arena | violet | They have stopped being polite. | | @hourglass
    Semi final | final | arena | silver | One more after this. Well, four. | | leap
    Eye of the storm | storm | bowl | slate | The worst night of the year to play. | | blitz
    The gauntlet | final | arena | plum | Exactly what it sounds like. | | @braid
    The night before | night | bowl | teal | Nobody will sleep. | | swarm
    The championship | final | arena | gold | Everything they have, all at once. |`),
];
export const FINAL = { 0: ['solo solo', 'solo cones solo', 'pair cones solo'], 99: ['line divers blitz fence trio', 'pair blitz divers trio bigs', 'blitz trio line leap bodyguard divers'] }; // these two were built by hand and stay as they are
// Medals of the first ten levels, in the places they went to. These may come down but never go up.
export const OLD = { 0: [6500, 9500, 13500], 4: [6500, 9000, 13000], 19: [7000, 10500, 15000], 29: [6500, 10000, 14500], 39: [7500, 12000, 18500], 49: [7500, 11500, 17500], 59: [7500, 12000, 18500], 69: [9000, 15500, 25500], 89: [9500, 17000, 28000], 99: [10000, 19000, 31000] };
// Bronze, silver and gold, as shares of what the bot scores on a level it gets through, health left over included. Clearing it is nearly
// always worth bronze, a tidy run silver, and gold takes showing off. On hard levels less is asked, as some of it goes to the trainer.
export const prize = (li, pts) => [[0.55, 0.38], [0.85, 0.66], [1.2, 1.08]].map(([a, b]) => (a + (b - a) * li / 99) * (Math.min(pts, 32000) + 1500)); // a few lucky runs do not set the price
// How often the bot should get through one drive: five times in six to begin with (it is clumsier than a person when there is room to think), one time in five at the end. Level 90 is as hard as level 9 used to be, when there were ten.
const CURVE = [[0, 0.84], [9, 0.82], [19, 0.79], [29, 0.75], [39, 0.7], [49, 0.65], [59, 0.59], [69, 0.53], [79, 0.45], [89, 0.35], [99, 0.2]];
export const curve = (li) => { let i = 1; while (CURVE[i][0] < li) i++; const [a, b] = [CURVE[i - 1], CURVE[i]]; return a[1] + (b[1] - a[1]) * (li - a[0]) / (b[0] - a[0]); };
// Each chapter opens a little easier than the last one closed, and ends with a big game. Within a level the last drive is the hardest.
export const target = (li, wi) => { const k = li % 10, p = curve(li) + (k === 9 ? -0.03 : k < 2 && li > 9 ? 0.03 : 0) + [0.05, 0, -0.05][wi] * Math.min(1, li / 20); return Math.min(0.97, Math.max(0.12, p)); };
export const men = (li, shaped) => Math.min(5, 2 + Math.floor(li / 18)) - (shaped && li > 17 ? 1 : 0); // no drive has fewer defenders than this
// Which of a level's drives have red ground: none to begin with, then one, then two. After level 70 it is down to luck.
export const shaped = (li, wi) => (li < 11 ? false : li < 30 ? wi === li % 3 : li < 70 ? wi !== li % 3 : null);
export const skill = (li) => +(0.6 + 0.35 * Math.min(1, li / 89) + 0.07 * Math.max(0, li - 89) / 10).toFixed(3);
export const team = (li) => +(li < 25 ? 0 : 0.2 + 0.5 * Math.min(1, (li - 25) / 64) + 0.08 * Math.max(0, li - 89) / 10).toFixed(2);
export const GRIP = { rain: 0.6, storm: 0.55, snow: 0.7, frost: 0.66 };
export const roomy = (li, look) => +((GRIP[look] ? 1.25 : 1.1) + 0.1 * (1 - li / 99)).toFixed(2); // slippery days get wider ways through
export const paid = (li) => (li < 3 ? [0, 0, 0] : li < 12 ? [1, 1, 2] : [2, 2, 2]);
