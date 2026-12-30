# GridBlocked

A physics-driven American football running game for Android, in the spirit of
*Backbreaker: Tackle Alley*. One runner, 100 yards, and everybody else trying to
flatten you. A hundred levels of one drive each, in ten chapters; he takes his bruises with him from one to the next,
and between levels the trainer will patch him up for points.

## Play it

- **Android:** build the APK (below), or download `broken-field-apk` from the latest
  *GridBlocked* run under the repository's Actions tab, then open it on your phone.
- **Browser:** `npm start`, then open http://localhost:8080. No install step.

| | Tilt (either way up) | Tap the sides (either way up) | Upright, one thumb dragging | Sideways, thumb stick | Keys |
|---|---|---|---|---|---|
| Steer | tip the phone | tap or hold the left or right side | drag anywhere | drag on the left side | A / D |
| Turn, as far as you like | keep it tipped | keep holding a side | keep your thumb over, or pull down to run back | keep the stick over, or pull it down to run back | hold A / D, or S to run back |
| Sprint | hold a thumb anywhere | hold the middle | push up and hold | push the stick up | W |
| Juke: one of the moves you have earned, picked at random | swipe left or right | corner buttons | flick left or right | arrow buttons | Q / E |
| Hurdle | swipe up | swipe up anywhere | flick up | up button | Space |
| Slide | swipe down | swipe down anywhere | flick down | down button | C |
| Break free when grabbed | tap anywhere, fast | tap anywhere, fast | tap anywhere, fast | tap anywhere, fast | any key, fast |
| Stiff arm | button | button | button | hand button | F |
| Showboat | hold the star | hold the star | hold the star | hold the star | V |
| Truck (when the meter is full) | yellow button | yellow button | yellow button | yellow button | T |

Tapping the sides is what you get to begin with. Tilt is off until you turn it on in Settings, and
turning *Tap sides to steer* off there gives the two drag-your-thumb layouts instead. Lighter graphics and motion blur are there too,
in case your phone needs them turned down.

Every move but the truck costs stamina, and steering gets heavier the faster you go.
Beaten defenders get up and chase; a steady run just holds them off, showboating does not.

- **Cut it fine.** Dodge in the last quarter of a second and time slows, the crowd gasps, and you
  get bonus points and half a truck meter.
- **Fight out of a grab.** When somebody has hold of you the buttons clear away, and every tap,
  anywhere on the screen, is a shove: three or so throw a man off, a giant takes more, and a sore
  arm shoves weaker. Fighting back also keeps you on your feet for longer.
- **Watch for pairs.** From level 26 on, defenders work together: one herds you at the touchline
  where another waits, or two come in high and low. The call flashes up as they start.
- **Look after him.** There is no fixed number of tries. Tackles take health, by how hard they land,
  and injuries take more; when it runs out he is carried off. He starts each level in the shape he left
  the last one. Points go into a purse, and between levels the trainer sells health back out of it.
- **Mind the red.** On many levels red ground funnels the field, bends it or splits it in two. A foot
  in it is out of bounds, though you can hurdle a corner. Painted panels pay 200, 400 or 800 times
  your multiplier, and the big ones are in awkward places.
- **Locker room.** *You* sets who you are: man or woman, five builds, skin, face, hair, beard, eyes and face paint. Medals (three hundred in all) unlock outfits (a rugby player, a soccer player), kits,
  helmets, celebrations and new jukes.
  None of them make you faster.
- **Replays.** Tackles replay from several cameras, and *Watch it back* does the same after a
  touchdown. *Save clip* records the replay as a video; on Android it goes to Movies/GridBlocked
  and can be shared from there (Android 10 or later).

## How it is put together

The game is plain JavaScript modules with no build step. `android/` is a thin native
wrapper that copies the game into the app and runs it full screen, offline.

- `src/world.js` – the whole simulation: movement, defenders, injuries, scoring. No rendering.
- `src/body.js` – the active ragdoll. Fifteen point masses whose "muscles" chase an
  animated pose. Hits weaken the muscles; losing balance switches them off.
- `src/gait.js` – the sprint cycle. Planted feet are solved so they do not slide.
- `src/poses.js` – the poses the muscles aim for, including limps.
- `src/huddle.js` – how defenders agree a plan. `src/locker.js` – everything medals unlock.
- `src/health.js` – what a tackle costs and what the trainer charges. `src/routes.js` – the red ground and the panels.
- `src/props.js` – rigid-body obstacles. `src/levels.js` – the patterns levels are made of.
  `src/campaign.js` – the hundred levels, as lists of those patterns. `src/progress.js` – what is won and what is open.
- `src/audio.js` – every sound, cut from real recordings (`snd/`), and the crowd that follows the play.
- `src/view.js` – the camera, and the order everything is drawn in (Three.js). It uses:
  - `tools/figure/` – makes the players in Blender (a CC0 body, clothes hung on him by a cloth simulation, folds baked into two pictures a suit); `src/figure.js` loads what it made, `src/rig.js` and `src/paint.js` pose and paint it, `src/players.js` draws everybody, `src/person.js` holds the choices for his looks, `src/after.js` what they all do once the whistle has gone.
  - `src/stadium.js` – stands, lights, and the four grounds. `src/turf.js` – pitch and grass. `src/crowd.js` – the people. `src/town.js` – houses and trees. `src/gear.js` – obstacles, posts and pads. `src/balls.js` – the three balls.
  - `src/replay.js` – picks the replay cameras. `src/clip.js` – records and saves them.
  - `src/weather.js` – rain, snow, lightning and so on.
  - `src/sky.js` – scatters sunlight through the air; lights the sky, the haze and the reflections.
  - `src/materials.js` – the shared surfaces. `src/post.js` – motion blur, glow, light shafts, colour grade.
  - `src/looks.js` – every colour and lighting setting, one block per setting.
- `src/haptics.js` – what each hit feels like on the vibration motor. `src/perf.js` – the performance recorder and speed test.
- `src/input.js` – touch, tilt and keyboard. `src/gesture.js` – tells flicks from drags. `src/main.js` – menus, HUD, camera, replays.

The hundred levels are planned in `tools/plan.mjs`: names, weather, what each chapter is made of, and
how often a tireless but average robot player should get through (nine times in ten on level 1, about one
in four on level 90, one in seven on level 100). `tools/campaign.mjs` tries line-ups in the simulator
until they are that hard and writes `src/campaign.js`. To change a level, change the plan and build its chapter again;
the notes at the top of the tool say how.

What might come next is in [ROADMAP.md](ROADMAP.md).

## Performance reports

The game always records how well it runs: frame times, script and physics time, draw calls,
memory, and on Android also heat, battery, processor use and clock speeds where the phone allows
it. **Settings, Export report** saves it as a text file (Downloads/GridBlocked on Android) with a
summary at the top. **Speed test** runs the same five stretches every time, so two phones or two
versions can be compared. Nothing leaves the phone unless you share the file.

## Tools

- `npm test` – physics and rules, plus a check that every level can be beaten but never by
  running straight.
- `npm run balance` – a bot plays every level and prints win rates and scores (`npm run balance 20 41 50` for levels 41 to 50 only).
- `node tools/injuries.mjs` – how often hits cause injuries.
- `python tools/sounds.py RAWDIR` – cuts the sounds in `snd/` again from the original recordings listed in `snd/SOURCES.md`, and rewrites `src/sounds.js` (needs numpy and ffmpeg). `tools/sounds.txt` says which seconds of which recording become which sound.
- `node tools/crowd.mjs` – photographs the game's characters for the crowd. `tools/skies.py`, `tools/ground.py` and `tools/trees.py` make the skies, lawn, concrete and trees from the downloads named at the top of each.
- `node tools/listen.cjs out.wav` – records the game's sound for a short made-up match, to listen to or measure.
- `node tools/film.cjs 5 15` – films the bot playing level 5 for 15 seconds (`TALL=1` for upright, `DPR=2` for sharper).
- `node tools/gait.cjs` and `node tools/moves.cjs` – contact sheets of the run and every move,
  with measurements of flight, foot slip and cadence.
- `node tools/report.mjs report.txt` – reads a performance report exported from the game's Settings.
- `node tools/touch.cjs` – checks every touch scheme, tilt included, with simulated thumbs.
- `node tools/play.cjs` – plays the real game in a phone-sized browser and saves screenshots
  to `shots/` (needs Playwright, and `npm start` running).

## Build the APK

Needs JDK 17+ and the Android SDK (platform 36).

    cd android && ./gradlew assembleRelease
    # app/build/outputs/apk/release/app-release.apk

Builds are signed with the checked-in `sideload.keystore`, which is public and only good for
testing. For a store release, set the `BF_*` variables listed in `android/app/build.gradle`
to use a private key.

Three.js (MIT) is in `vendor/`; Lilita One and Nunito (OFL) are in `fonts/`. Pictures and sounds are all CC0:
[art/SOURCES.md](art/SOURCES.md) and [snd/SOURCES.md](snd/SOURCES.md) say where each came from.
