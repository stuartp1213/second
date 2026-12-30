# GridBlocked: to do

Things asked for and not started. Newest last.

## Career mode, New Star Soccer style

Sign for a team and play real games of American football as a runner, a receiver
or the man who takes the kicks back. Today's game becomes **Tackle Alley**, the
arcade mode. The model for it is New Star Soccer: the match goes by as text, and
the game only hands over when the ball reaches our man.

**First step: one season, eight games.** It needs no blockers, passing or clock.

- A game is a ticker of short lines ("3rd and 6. They look for you.") that stops
  three times and lets him play: a kick return, a short-yardage run, a last-minute
  dash. How far he gets decides what the next lines say, and the score.
- A table of eight invented teams, a rival, and a cup final if he gets that far.
- Between games one choice, and not enough energy for everything, as in New Star
  Soccer: **train** (a small, honest gain in wind, balance or cutting), **rest**,
  **see the trainer**, or spend time with the **boss**, the **team** or the **fans**.
  Each of the three has a mood that changes what he gets: more of the ball, better
  blocks, better money.
- A purse and a shop: boots that suit a wet or a frozen field, tape, a better bed.
  Money comes from the games and from sponsors who want something ("score in the
  last quarter"). All names are made up.
- Injuries and health carry from game to game. That already works in the arcade.

**What it can reuse:** running, moves, tackling, injuries, the purse and trainer,
crowd, grounds, replays, the locker room.

**Second step, if the season is fun:** a line that blocks, a quarterback who hands
off or throws, a route to run and a pass to catch. Try one drive as a runner behind
a real line before building any more on top.

## Better 3D models: ComfyUI, TRELLIS.2 and Blender

The workflow as received:

1. Get ComfyUI (portable) and the Trellis2 model.
2. Get Blender (portable).
3. Give Claude the paths to the ComfyUI and Blender folders.
4. Have Claude create a ComfyUI workflow for Trellis2. For humanoids the output
   should be in an A or T pose with spread fingers.
5. Give Claude a reference image and have it use ComfyUI and Trellis to create a
   watertight model, then Blender to retopologise, refine and rig it.

**The look to aim for** (seven reference pictures and four turntable videos, 28 December;
today's bodies, made by `tools/figure`, follow it): stylised but
believable football players. Broad chest and narrow waist, modest shoulder pads,
clear arm and leg muscles, thigh and knee pads with moulded ridges, trouser seams
and waistband, V collar, outlined numbers, wristbands and elbow bands, two-tone
gloves, helmets with panel lines, vents, mask clips and a visor, studded boots,
soft folds at the hem, and a cool light catching the edges. Take the style only:
no logos, team names or characters from the pictures.

Before starting:

- It runs on a PC with a strong graphics card, not in the cloud session this game
  is built in. That PC has to be connected to the session first.
- Check the graphics card has enough memory for the model, and check the licences
  of the model and of anything it produces.
- Reference images must be our own or licensed: no real players, teams or logos,
  and nothing lifted from another game.

What the game needs from a new model, so it drops straight in:

- one mesh, in the rest pose of `src/rig.js`, weighted to its bones, at most three
  bones to a vertex
- about the same number of triangles as now, in a near and a far version, because
  up to fourteen men are on screen at once
- parts marked as jersey, trousers, helmet and so on, so that kits, numbers, dirt,
  injuries and the locker room keep working

## What five researchers suggested

Researched and argued out on 29 and 30 December: game feel, design, speed on the phone, looks,
sound and controls. This is the joint order. A tick means it is in the game.

| | Idea | Work |
|---|---|---|
| ✓ | Moves that answer at once: quicker flicks, an earlier push, presses remembered longer | done in 0.9.0 |
| ✓ | Whiplash: a hit bends him about the place it lands | done in 0.9.0 |
| ✓ | Freeze for a blink instead of slow motion when he does the hitting | done in 0.9.0 |
| 1 | Choose each man's detail by his size on screen; let men hide what is behind them | medium, after a new speed test from the phone |
| 2 | Lean the whole man over his standing foot, and plant it when he cuts, with its own sound | small, then medium |
| 3 | Steadier tilt: an averaged centre, calm during swipes, a strength slider | small |
| 4 | With tilt: tap anywhere to stiff-arm | small, after 3 |
| 5 | Hits that arrive in stages: pads, breath, ground, crowd | small |
| 6 | Three goals per level that ask for a different run, filling a stamp book | medium |
| 7 | A stumble that a quick tap can save | medium |
| 8 | Endurance: drive after drive until he is carried off, and a run of the day | small to medium |
| 9 | Key poses from motion capture for hard turns, limps, big men and getting up | medium |
| 10 | Smooth joins between poses, and curves through the frames of a slow replay | small |
| 11 | Faces that react; a television director for the aftermath | medium |
| 12 | Bonus games: a goal-line stand, race the clock, kick returns | small to medium each |

**Motion capture we may use, with a credit in the game:** [ACCAD, Ohio State](https://accad.osu.edu/research/motion-lab/system-data)
(CC BY 3.0) and [100STYLE](https://www.ianxmason.com/100style/) (CC BY 4.0). Not Mixamo, LAFAN1 or the Bandai Namco set.
CMU's is free to use but has no Creative Commons licence. Jukes stay hand-made: they have to answer at once.

**Decided against:** WebGPU (Three.js cannot carry our surfaces across), 120 frames a second, ambient occlusion and
depth of field (the graphics chip is full), motion matching or a trained movement network, streaks, login gifts, expiring
prizes, random boxes, and more levels of the same.

## Decisions worth remembering

- One drive per level since 0.9.0. His health, injuries and purse carry from level to level, so the trainer has somewhere to be.
- Grass is lit a tuft at a time and is not smoothed by alpha-to-coverage, which cost more than it showed.
- From seven metres out men get the light body, and everybody's shadow and reflection does.
- A near miss gets a gasp from the crowd, not a roar. The roar is for the touchdown.
- Slow motion is for the late dodge, the grab, the broken bone and the tackle. Everything he does to them gets a freeze of about a twentieth of a second.
- Loosening the joints alone did not show, because the trunk springs back in a twentieth of a second. Whiplash moves the pose.
