# Broken Field

A physics-driven American football running game for Android, in the spirit of
*Backbreaker: Tackle Alley*. One runner, 100 yards, and everybody else trying to
flatten you. Ten levels of three drives each; four downs per level.

## Play it

- **Android:** build the APK (below), or download `broken-field-apk` from the latest
  *Broken Field* run under the repository's Actions tab, then open it on your phone.
- **Browser:** `npm start`, then open http://localhost:8080. No install step.

| | Upright, one thumb | Sideways, two thumbs | Keys |
|---|---|---|---|
| Steer | drag anywhere (or tilt, in Settings) | drag on the left side (or tilt) | A / D |
| Sprint | push up and hold | push the stick up | W |
| Juke | flick left or right | arrow buttons | Q / E |
| Hurdle | flick up | up button | Space |
| Slide | flick down | down button | C |
| Spin | tap | circling-arrow button | R |
| Turn round | button | pull the stick down | S |
| Stiff arm | button | hand button | F |
| Showboat | hold the star | hold the star | V |
| Truck (when the meter is full) | yellow button | yellow button | T |

Every move but the truck costs stamina, and steering gets heavier the faster you go.
Beaten defenders get up and chase; a steady run just holds them off, showboating does not.

## How it is put together

The game is plain JavaScript modules with no build step. `android/` is a thin native
wrapper that copies the game into the app and runs it full screen, offline.

- `src/world.js` – the whole simulation: movement, defenders, injuries, scoring. No rendering.
- `src/body.js` – the active ragdoll. Fifteen point masses whose "muscles" chase an
  animated pose. Hits weaken the muscles; losing balance switches them off.
- `src/gait.js` – the sprint cycle. Planted feet are solved so they do not slide.
- `src/poses.js` – the poses the muscles aim for, including limps.
- `src/props.js` – rigid-body obstacles. `src/levels.js` – levels as lists of named patterns.
- `src/view.js`, `src/looks.js` – Three.js drawing, and all the colours.
- `src/input.js` – both touch schemes, tilt and keyboard. `src/main.js` – menus, HUD, camera, replays.

To change a level, edit its pattern lists in `src/levels.js`, then run `npm run balance`.

## Tools

- `npm test` – physics and rules, plus a check that every drive can be beaten but never by
  running straight.
- `npm run balance` – a bot plays every drive and prints win rates and scores.
- `node tools/injuries.mjs` – how often hits cause injuries.
- `node tools/film.cjs 5 15` – films the bot playing level 5 for 15 seconds (`TALL=1` for upright).
- `node tools/gait.cjs` and `node tools/moves.cjs` – contact sheets of the run and every move,
  with measurements of flight, foot slip and cadence.
- `node tools/touch.cjs` – checks both touch schemes with simulated thumbs.
- `node tools/play.cjs` – plays the real game in a phone-sized browser and saves screenshots
  to `shots/` (needs Playwright, and `npm start` running).

## Build the APK

Needs JDK 17+ and the Android SDK (platform 36).

    cd android && ./gradlew assembleRelease
    # app/build/outputs/apk/release/app-release.apk

Builds are signed with the checked-in `sideload.keystore`, which is public and only good for
testing. For a store release, set the `BF_*` variables listed in `android/app/build.gradle`
to use a private key.

Three.js (MIT) is in `vendor/`; Lilita One and Nunito (OFL) are in `fonts/`.
