# Zombie Spread Simulator: Plan

A modern take on the old browser toy: a top-down pixel map of streets and buildings, red pixels for humans, green pixels for zombies. Click a human to start the outbreak, then watch it spread.

This version keeps the 1-pixel look but adds:
- smarter humans who hide, arm themselves and group up
- maps built from real places

---

## 1. Real maps: use OpenStreetMap, not Google

**Short answer:** yes, you'll be able to pick any area in the world, but the data should come from **OpenStreetMap (OSM)**, not Google Maps.

**Why not Google**
- The Google Maps Platform terms don't allow scraping tiles, caching them, or extracting data (such as building outlines) from their imagery. A public project doing that could get its API key banned.
- Pulling buildings out of a satellite photo also needs computer vision, and the results are messy: trees cover roads, shadows look like walls.

**Why OSM works better**
- OSM gives you clean **vector data**: exact building outlines, road centre lines with types (motorway, residential, footpath), parks, water, car parks.
- Buildings come with **tags** like `shop=supermarket`, `amenity=police`, `amenity=hospital` and `amenity=pharmacy`. That means real places can drive gameplay: the actual Tesco on your street has food, and the actual police station has weapons.
- It's free to use (ODbL licence). We just show "© OpenStreetMap contributors".
- The **Overpass API** returns everything inside a bounding box as one JSON request, straight from the browser.

**How it works**
1. **Pick an area.** A Leaflet map with OSM tiles, a search box ("Dundee city centre") and a drag-to-select rectangle. The area is capped at about 600 m × 600 m so it stays playable.
2. **Fetch.** Request `way["building"]`, `way["highway"]`, `landuse`, `leisure`, `natural=water` and `amenity`/`shop` points inside that box from Overpass.
3. **Project.** Convert latitude and longitude to local metres (an equirectangular projection is fine at this scale).
4. **Rasterise** into a grid where 1 cell = 1 m and 1 cell = 1 pixel:
   - Roads are drawn as thick lines, with width based on type (primary ≈ 10 m, residential ≈ 6 m, footway ≈ 2 m).
   - Buildings become a filled interior plus a 1-cell **wall** outline.
   - **Doors** are placed where a building wall is next to a road or footpath (1 to 3 per building).
   - Parks are walkable, water is not, and anything else (gardens, yards) is walkable but slow.
5. **Classify buildings** from their tags into loot types (see §3). Untagged buildings count as houses.
6. **Cache** the result in IndexedDB. The bounding box goes in the URL, so you can share a link to a city.

**Optional extra:** a toggle that fades a real satellite or street basemap behind the pixel grid, purely for display. This needs a provider whose terms allow it (Mapbox, Esri or MapTiler, all with free tiers). It isn't needed for the simulation.

**Fallback:** a **procedural generator** for offline play and quick games. It makes a grid of blocks, splits them into building lots and adds a park or two. This is also the first thing we build (Phase 1).

---

## 2. Tech stack

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript | Safer for a sim with many moving parts |
| Build | Vite | Fast; outputs a static site (GitHub Pages works) |
| Rendering | Canvas 2D, one pixel per cell via `ImageData`, scaled up with `image-rendering: pixelated` | Keeps the original look and is very fast |
| Simulation | Runs in a **Web Worker**, fixed ticks (e.g. 20 per second) | Keeps the UI smooth on phones |
| Agent data | Typed arrays (struct-of-arrays) | Handles 5,000+ agents without strain |
| Map picker | Leaflet + OSM tiles + Overpass API | Free, with no API key |
| Tests | Vitest for the map rasteriser and AI scoring | |

The app will run on both laptop and phone (touch for pan, zoom and tap-to-infect).

---

## 3. The simulation

### World grid
Each cell has a type: `road`, `ground`, `floor`, `wall`, `door`, `water`, `barricade`. Each also stores a building ID, a noise level and a loot type.

### Pathfinding: flow fields instead of per-agent A*
Running A* for thousands of agents is too slow. Instead, a few shared **Dijkstra maps** (flow fields) are recalculated every few ticks:
- **Toward humans.** Zombies follow it downhill ("scent").
- **Toward zombies.** Humans use it to run away: take this map, multiply it by about -1.2 and re-smooth it. This is the classic "flee map" trick, and it makes humans run *around* corners instead of into dead ends.
- **Toward each loot type** and **toward safe houses**, so humans can find weapons and shelter.

Each agent then just looks at its 8 neighbouring cells, so moving is very cheap.

A **spatial hash** handles nearby-agent checks such as "who can I see or bite?"

### Zombies (simple finite state machine)
- **Wander**: random walk, drifting toward noise.
- **Chase**: a human is within sight (line-of-sight check on the grid) → follow the scent map.
- **Attack**: next to a human → bite chance per tick. A bitten human becomes *infected* (see incubation below).
- **Bash**: at a barricade or door with humans inside → damage it until it breaks.
- **Hearing**: gunshots, screams and car alarms create **noise** that spreads across the grid and pulls zombies in. Guns are powerful but noisy, which is a good trade-off.

### Humans (utility AI)
Every few ticks each human scores its options and picks the best one. The scores depend on fear, health, weapon, ammo, group size, hunger and time of day.

| Action | Scores high when |
|---|---|
| Flee | Zombies are close and the human is unarmed |
| Hide | A building is near, zombies are around, and the human is alone |
| Barricade | Inside a building with others, and planks are available |
| Loot | No zombies nearby, and the human needs a weapon, ammo or food |
| Fight | Armed, the group is big, and there are few zombies |
| Regroup | Alone, and other humans are visible or recently heard |
| Rescue | A group member is being attacked, and the human is brave and armed |
| Panic | Fear is very high: random running, which can trigger stampedes |

**Personality traits**, rolled per person: bravery, selfishness and speed. Some humans abandon their group, and some go back for people.

**Weapons, found by building type:**
- Houses: kitchen knife, bat
- Hardware store: axe, planks for barricades
- Police station or gun shop: pistol, shotgun (noisy!)
- Hospital or pharmacy: medkits (can cure a bite during incubation)
- Supermarket: food (supports a long siege)

**Groups:** humans who meet form a group with a leader. Followers use a "follow the leader" field, so groups move as blobs, with armed members on the outside.

### Infection
- **Incubation:** a bitten human turns after 10 to 60 seconds and **keeps acting normally until then**. This is what makes safe houses fall from the inside, as in good zombie films.
- Optional settings: zombie speed, bite chance, incubation time, and whether zombies decay over time.

### Render layers
Map → loot glints → humans (red) / infected (orange-red, optional "reveal" toggle) / zombies (green) / armed humans (yellow?) → noise ripples → selection highlight.

---

## 4. Build phases

**Phase 1: classic feel (MVP)**
- Procedural map, canvas renderer, sim worker
- Humans wander and flee, zombies chase and bite, click to infect
- Pause, play, 1×/4×/16× speed, live population counters
- *Goal: it already feels like the original toy.*

**Phase 2: smart humans**
- Flow fields, utility AI, hiding in buildings, doors, barricades
- Loot and weapons, combat, noise
- Groups and regrouping
- Incubation

**Phase 3: real maps**
- Leaflet area picker, Overpass fetch, rasteriser, building classification
- IndexedDB cache, shareable URLs, OSM attribution

**Phase 4: polish and extra features** (pick from below)

---

## 5. Feature ideas

**Watching the story unfold**
- **Follow cam:** tap any pixel to follow that person. They get a generated name and a running log: *"Sandra grabbed a shotgun from Morrisons. Sandra joined a group of 4. Sandra was bitten at 14:32. Sandra hid it from the group…"*
- **Outbreak graph:** a live line chart of Susceptible / Infected / Zombie / Dead (a real SIR epidemic curve).
- **Heatmap overlay:** where people died, where people survived, and which buildings held out longest.
- **Replay:** the sim is deterministic from a seed, so you can rewind or re-watch, and share "seed + map" links.

**God-mode tools (sandbox)**
- Drop a supply crate, drop a car alarm (noise lure), call an airstrike, send in a military squad, place barricades, start a fire
- Set the number of patient zeros, or place zombies anywhere

**World**
- **Day/night cycle:** humans see less at night and zombies get bolder. Human torches create small light cones in pixel style.
- **Weather:** rain dampens noise, fog cuts sight.
- **Zombie types:** runner (fast, fragile), tank (breaks barricades), screamer (alerts others).
- **Evacuation point:** a helicopter arrives at a random rooftop or park after N minutes, and humans must reach it. This works as a win condition.
- **Cars** on major roads: fast escape, but noisy and they crash.

**Game modes**
- **Sandbox:** the classic version, just watch.
- **Survivor:** you control one human (or direct a group) and must reach the evac point.
- **Outbreak:** you play the zombies. Choose patient zero and infect 95% before evac.
- **"How long would my street last?":** enter your postcode, run the sim 10× and get a survival score to share.

**Performance stretch goals**
- WebGL renderer for 20k+ agents, or move the sim to WebAssembly (Rust)
- Larger maps split into chunks

---

## 6. Proposed file layout

```
zombie-sim/
  index.html
  src/
    main.ts               UI, input, camera
    render/canvas.ts      ImageData pixel renderer
    sim/worker.ts         tick loop, message protocol
    sim/world.ts          grid, cell types, noise
    sim/agents.ts         typed-array agent storage
    sim/flowfield.ts      Dijkstra maps
    sim/zombie.ts         zombie FSM
    sim/human.ts          utility AI
    sim/spatialHash.ts
    map/procedural.ts     generated city
    map/osm.ts            Overpass fetch and parse
    map/rasterise.ts      polygons/lines → grid, door placement
    map/picker.ts         Leaflet area selection
    ui/hud.ts             counters, graph, speed controls
  tests/
```

---

## 7. Open questions for tomorrow

1. Is a pure web app (works on phone and laptop, can be hosted free on GitHub Pages) OK? The repo also has a Java project; this would live separately in `zombie-sim/`.
2. Which game mode should come first: sandbox only, or a playable survivor or zombie mode too?
3. Map size versus agent count: roughly 500 m² with 1,000 to 3,000 people?
4. Any particular town to use as the first real-map test case?
