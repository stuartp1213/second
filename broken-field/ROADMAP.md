# GridBlocked: to do

Things asked for and not started. Newest last.

## Career mode

Sign for a team, then play in real games of American football, either as the
receiver or as the runner who has to make up the yards. Today's game becomes
**Tackle Alley**, the arcade mode.

What it needs that the game does not have yet:

- a full set of downs: ten yards to go, a line of scrimmage, a clock and a score
- team-mates: a line that blocks, a quarterback who throws, somebody to hand off
- a pass to catch: run a route, get open, time the catch, then run
- a season around it: contract, fixtures, table, stats, a reason to care

What it can reuse as it is: the running, moves, tackling, injuries, crowd,
grounds, replays and the locker room.

A sensible first step is one playable drive as a runner behind a real line, to
find out whether blocking is fun before building a season on top.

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
a first pass at it is already in `src/sculpt.js` and `src/players.js`): stylised but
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

- one mesh, in the T pose of `src/sculpt.js`, weighted to its bones, at most three
  bones to a vertex
- about the same number of triangles as now, in a near and a far version, because
  up to fourteen men are on screen at once
- parts marked as jersey, trousers, helmet and so on, so that kits, numbers, dirt,
  injuries and the locker room keep working
