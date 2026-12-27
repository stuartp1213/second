# Broken Field

A physics-driven American football running game for Android, in the spirit of
*Backbreaker: Tackle Alley*. One runner, 100 yards, and everybody else trying to
flatten you. Ten levels of three drives each; four downs per level.

## Play it

- **Android:** build the APK (below), or download `broken-field-apk` from the latest
  *Broken Field* run under the repository's Actions tab, then open it on your phone.
- **Browser:** `npm start`, then open http://localhost:8080. No install step.

| | Touch | Keys |
|---|---|---|
| Steer | drag on the left side (or tilt, in Settings) | A / D |
| Sprint / showboat | push the stick up / pull it down | W / S |
| Juke | arrow buttons | Q / E |
| Hurdle | up button | Space |
| Spin | circling-arrow button | R |
| Slide | down button | C |
| Stiff arm | hand button | F |
| Truck (when the meter is full) | yellow button | T |

## How it is put together

The game is plain JavaScript modules with no build step. `android/` is a thin native
wrapper that copies the game into the app and runs it full screen, offline.

- `src/world.js` – the whole simulation: movement, defenders, injuries, scoring. No rendering.
- `src/body.js` – the active ragdoll. Fifteen point masses whose "muscles" chase an
  animated pose. Hits weaken the muscles; losing balance switches them off.
- `src/poses.js` – the poses the muscles aim for, including limps.
- `src/props.js` – rigid-body obstacles. `src/levels.js` – levels as lists of named patterns.
- `src/view.js`, `src/looks.js` – Three.js drawing, and all the colours.
- `src/main.js` – menus, HUD, camera, replays.

To change a level, edit its pattern lists in `src/levels.js`, then run `npm run balance`.

## Tools

- `npm test` – physics and rules, plus a check that every drive can be beaten but never by
  running straight.
- `npm run balance` – a bot plays every drive and prints win rates and scores.
- `node tools/injuries.mjs` – how often hits cause injuries.
- `node tools/film.cjs 5 15` – films the bot playing level 5 for 15 seconds.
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
