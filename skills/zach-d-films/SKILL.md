---
name: zach-d-films
description: Makes a 3D cartoon "what if" explainer short (9:16) in the style of Zack D. Films-type videos, using the Fruit Wars 3D GLB character, weapon, arena, and garden environment library in three.js. Includes Fruit Warriors (Apple, Lemon, Pear, Plum + 12 halved slice variants), 6 garden weapons, 3 vibrant garden arenas (`garden_beds`, `orchard_courtyard`, `berry_meadow`), 6 garden props (`wheelbarrow`, `watering_can`, `clay_pot`, `compost_crate`, `garden_bucket`, `garden_hose`), 4 fruit trees, collision resolution, slow-motion impacts, sparks, juice splashes, and 1 to 3 word captions timed to the voiceover. Use when the user asks for /zach-d-films, a 3D cartoon explainer, a "could X stop Y" or "what if" short with Fruit Wars characters and props.
---

# /zach-d-films

```
┌──────────────────────┐
│      blue sky        │  procedural 3D people and props, soft shadows
│    ◕‿◕   ⛨           │  depth of field, bloom, light grain
│   /▓▓▓\  ⟶  •        │  slow-motion impacts, sparks, juice splashes & shake
│     ▓▓               │
│     arrows           │  1-3 word captions, white bold, lower third
└──────────────────────┘
```

A worked Fruit Wars example comes with it: `engine/` is a finished 18 s short, "Fruit Wars: The Battle for the Garden" (6 shots: an elevated 16-warrior 4-army establishing march across `berry_meadow`, a 18-warrior army charge across sunny `garden_beds` raised planters and red barn, a frontline general duel in `orchard_courtyard` with rose pergola arch + bunting + greenhouse and speed-ramped `timeWarp` + sparks + `juiceSplash` + `glowSprite`, a Pear & Plum flank ambush in `berry_meadow` beside the lily pond and berry bushes, a bullet-time clean slice into `lemon_halved_1` in front of the pergola with Donkey watching, and a 28-warrior 4-legion courtyard rally). It ships without its voiceover, so you bring a voice. Not affiliated with Zack D. Films; "the style" means the format: a question, a misconception, a "But" twist, building examples and a payoff.

Additionally, the engine features a reusable **4-Face Intro Bumper pipeline** (`intro.html`, `src/intro_main.js`, `render_intro.mjs`, `prepend_intro.mjs`, pre-rendered `assets/intro_bumper.mp4`): full-screen macro face swaps **Lemon → Apple → Pear → Plum** followed by a **1.00 s** pure black screen (`2.80 s` total at `1080×1920`, `30 fps`). To prepend it to any rendered reel:
```bash
node prepend_intro.mjs <main.mp4> <out.mp4>
```

## First use
Resolve `SKILL_DIR` to the directory containing this `SKILL.md` file, and `KIT` to `<SKILL_DIR>/../../kit`.

**Windows (PowerShell):**
`python3` is often the Microsoft Store stub and the venv lives in `Scripts\`, so use this instead:
```powershell
$KIT = (Resolve-Path "$SKILL_DIR\..\..\kit").Path
if (-not (Test-Path "$KIT\node_modules\playwright")) { powershell -ExecutionPolicy Bypass -File "$KIT\setup.ps1" }
if (-not (Test-Path "$KIT\.venv\Scripts\python.exe") -or -not (Test-Path "$KIT\models")) { powershell -ExecutionPolicy Bypass -File "$KIT\setup.ps1" -Voice }
$PY = "$KIT\.venv\Scripts\python.exe"
```
In the steps below on Windows: use `python` (or `py -3`) where it says `python3`; for step 2 use
`Copy-Item -Recurse "$SKILL_DIR\engine" <project>; New-Item -ItemType Junction -Path <project>\node_modules -Target "$KIT\node_modules"`
(a junction needs no admin rights, unlike `ln -s`). Everything else (`node render.mjs`, `ffmpeg`) runs unchanged.

**macOS / Linux (bash):**
```bash
KIT=$(python3 -c 'import os,sys;print(os.path.realpath(os.path.join(sys.argv[1],"..","..","kit")))' "$SKILL_DIR")
[ -d "$KIT/node_modules/playwright" ] || bash "$KIT/setup.sh"
[ -x "$KIT/.venv/bin/python" ] && [ -d "$KIT/models" ] || bash "$KIT/setup.sh" --voice   # word timings + free voice, ~1 GB once
PY="$KIT/.venv/bin/python"
```
Needs ffmpeg, Node.js 18+, and Python 3.10–3.13 (for Kokoro voice + Parakeet alignment). It renders with WebGL in headless Chrome: about 0.2 to 0.5 s a frame on a Mac, a few minutes for a short. On a machine without a usable GPU, set `GL=swiftshader` (much slower).

## The engine
| File | What |
|---|---|
| `src/shots.js` | **The edit.** `REQUIRED_ASSETS` (list of `MODEL_MANIFEST` keys to preload), `CAPTIONS` (`[start, text, end?]`), `FADES` (dips to black), `DURATION`, one function per shot and the `SHOTS` list (`{start, end, build}`). A shot's `build({makeStage})` returns `{scene, camera, update(t)}`; `update` gets time inside the shot and may return `{dof, bloom, exposure}`. |
| `src/assets.js` | **Fruit Wars GLB loader, skeletal animation, collisions & grounding.** `MODEL_MANIFEST` (48 `.glb` files under `assets/models/`), `preloadAssets(keys)`, `surfaceY(terrain, x, z)`, `cloneModel(key, opts)`, `makeFruitWarrior(kind, {height})` (17 skeletal clips via `.animate(clip, t, {speed, loop, blendFrom, blend})` with dynamic per-frame `Foot_L`/`Foot_R` ground clamping, `bodyRadius`/`fullRadius` collision bounds on `root.userData`, procedural facial rig `warrior.updateFace(t, { mood, blinkSeed, lookX, lookY })`), `.attachWeapon(...)` / `warrior.attachCrown(...)` / `warrior.attachShield(...)` locked into commander sockets (`WeaponSocket_R`, `WeaponSocket_L`, `CrownSocket`, `ShieldSocket_L`), `.placeOn(terrain, x, z, rotY)`), `makeSliceableWarrior(kind, {variant, height, weapon, weaponScale})` (`updateSlice(t, tImpact, {..., splitDirs})` swaps animated warrior into physics-tumbling halves and drops the held weapon cleanly away via optional `splitDirs`), `makeHalvedFruit(kind, variant, {height})`, `makeSquad(kind, {count, columns, spacing, soldierHeight, includeGeneral, generalHeight, weapon, generalWeapon})` (enforces safe inter-warrior spacing and supports `maxDist` frontline melee transitions in `updateBattle(t, {mode, terrain, advanceSpeed, maxDist, heading, basePos})`), `makeDonkey({height})` (articulated Garden Donkey easter-egg bystander with `bodyRadius`/`fullRadius`, `.placeOn(terrain, x, z, rotY)`, `.attachHat(...)`, and `.watch(t, {terrain, x, z, lookAt, bodyOffsetYaw, reactTime, seed})`), `resolveCollisions(actors, {terrain, padding, iterations, useFullRadius})` (pairwise XZ separation across characters, squads, props, and donkeys), `makeWeapon(kind, {scale, length})`, `makeGear(kind, {scale})` (`helm_apple`, `helm_lemon`, `helm_pear`, `helm_plum`, `shield_wood`, `shield_potlid`, `hat_donkey`), `makeArena(kind, {targetWidth})` (`garden_beds`, `orchard_courtyard`, `berry_meadow` with animated wind-swaying `*SwayFlora` meshes via `arena.updateEnv(t)`, plus legacy `colosseum` / `open_field`), `makeGardenProp(kind, {height, scale})` (`wheelbarrow`, `watering_can`, `garden_bucket`, `garden_hose`, `clay_pot`, `compost_crate`, plus landmark props `scarecrow`, `garden_well`, `beehive` with animated `BeehiveBees`, with `.placeOn(terrain, x, z, rotY)`), `makeTree`. |
| `src/props.js` | Weapon shorthands (`gardenAxe`, `gardenShears`, `glassBottle`, `hoe`, `rake`, `stick`), garden prop shorthands (`wheelbarrow`, `wateringCan`, `clayPot`, `compostCrate`, `gardenBucket`, `gardenHose`, `scarecrow`, `gardenWell`, `beehive`), gear shorthand/builders including `makeGear` and `makeGardenProp`, plus VFX (`glowSprite`, `sparks`, `juiceSplash`, `streak`, `shadow`, `box`). |
| `src/anim.js` | `kf` keyframes, easings, `range`, `cam(fov)`, `place(camera, pos, look)`, `shake`, `impactShake`, `timeWarp(t, slowStart, slowEnd, slowFactor)`, `ikArm`. |
| `src/textures.js` | Deterministic `rng` and radial `glowTexture` used by VFX sprites and sparks. |
| `src/main.js` | Preloads `REQUIRED_ASSETS`, sets up renderer, sky, lighting, depth of field, bloom, grade, and `window.renderAt(t)`. |

## Steps
1. **Script.** Read `<SKILL_DIR>/../../lore/FRUIT_WARS_LORE.md`, `<SKILL_DIR>/../../lore/STORY_LOG.md` (season arc, episode statuses, canon facts) and `<SKILL_DIR>/../../lore/factions.json` via `read_file` when creating Fruit Wars stories; after rendering an episode, update its status and add new canon facts to `STORY_LOG.md` (use canonical faction territories, generals vs. soldiers, doctrines, and signature weapons; showcase armies with `makeSquad`). Use the user's script, or draft one in the format: "If you…" hook, "some people think…", a "But" twist, examples that build, the mechanism, a payoff that answers the hook. About 2.5 words a second (70 to 90 words for 30 s). Check the facts.
2. **Project.** Copy the engine to a new folder (`<project>` must not exist yet) and link the shared packages:
   ```bash
   cp -R "$SKILL_DIR/engine" <project> && ln -s "$KIT/node_modules" <project>/node_modules
   ```
   Write the script into `<project>/script.json` as a list of sentences.
3. **Voice.** Best is the user's own recording; convert it with `ffmpeg -i <take> -ac 1 -ar 44100 <project>/audio/vo.wav`. Otherwise, from the project, the free Kokoro voice: `"$PY" "$SKILL_DIR/../stick-figure/engine/tools/tts_kokoro.py" [voice] [speed]` (defaults `am_michael 1.12`; also `af_heart`, `am_adam`, `bm_george`) writes `audio/vo_kokoro.wav`; copy it to `audio/vo.wav`. For the browser preview only, also save it as `audio.m4a` (`main.js` plays that file).
4. **Captions.** `"$PY" "$KIT/words.py" audio/vo.wav script.json` writes `audio/vo.words.json` (the voiceover's name with `.words.json`). Then `python3 captions.py audio/vo.words.json` prints `CAPTIONS` and `DURATION` to paste over the ones in `src/shots.js`. Set `FADES` around your "But" cut (the example dips at 6.2 s), or `[]`.
5. **Shots.** Plan a shot every 2 to 4 s (8 to 10 for 30 s, 3 for 10 s), cutting on caption beats, the mechanism shot longest. List every asset key your shots instantiate in `REQUIRED_ASSETS` at the top of `src/shots.js` (so only needed `.glb` files are preloaded). Write one function per shot by copying the closest example, change the warriors, weapons, arenas, poses and camera, and list them in `SHOTS` with start and end times (delete the example functions you don't use).
   - `update(t)` must depend only on `t`: a render can start in the middle of a shot.
   - Always ground characters and armies using `warrior.placeOn(arena, x, z, rotY)` or `squad.updateBattle(t, { terrain: arena, ... })` so feet sit strictly on top of the floor (`surfaceY`).
   - Drive actions with real skeletal clips (`warrior.animate('SwingHeavy', t, ...)` / `'Walk'` / `'Jump'` / `'Hit'` / `'Knockdown'`) and attach weapons created with default `makeWeapon` / `gardenAxe()` proportional scale (`1:1` handle grip without arbitrary `{length}` overrides unless intentionally resizing) via `warrior.attachWeapon(...)` into `WeaponSocket_R` / `WeaponSocket_L`.
   - Prevent character intersections in every animated frame: call `resolveCollisions([warriorA, warriorB, squad1, squad2, donkey], { terrain: arena, padding: 0.14 })` at the end of `update(t)`, pass `maxDist` to `squad.updateBattle(...)` so charging armies stop at the frontline to fight, and pass directional `splitDirs` to `updateSlice(...)` so sliced halves fly away from the attacker rather than clipping through them.
   - Use `makeSliceableWarrior` for clean bullet-time splits paired with `timeWarp`, `juiceSplash`, `sparks`, `glowSprite`, and `impactShake`.
   - For hit/impact VFX, use `juiceSplash`, `sparks`, `glowSprite`, and `impactShake`. Do **NOT** use circular ring overlays (`rippleOverlay`, `dustRing`, `slashArc`) around struck fruit warriors.
   - Prefer colorful garden battlegrounds (`garden_beds`, `orchard_courtyard`, `berry_meadow`) dressed with sideline garden props (`wheelbarrow`, `wateringCan`, `clayPot`, `compostCrate`, `gardenBucket`, `gardenHose`) positioned outside character lanes (`userData.collisionFixed = true`), large dynamic scenes (`makeSquad` with 6–12 soldiers per side, low-angle tracking cameras `y ≈ 0.9–1.5`, and speed ramps) rather than static 2-figure shots.
   - Keep camera corridors unobstructed (`|z| <= 11.0`, on the `-Z` front side of the 30x30 garden arenas) so fences or pergola columns never block the lens.
   - Occasionally place the Fruit Wars easter-egg bystander donkey (`makeDonkey`, `'donkey'` in `REQUIRED_ASSETS`) in the background of some shots (around 1–3 shots per short, not every shot, kept within the narrow 9:16 background frustum `|x| <= 1.5` at `z ≈ -4..-5` so he isn't clipped off-screen) using `donkey.watch(t, { terrain, x, z, lookAt })` so he quietly stands on the sidelines and watches the battle unfold.
   - Custom extra `.glb` models can be placed under `assets/models/` and loaded via `cloneModel('./assets/models/my_prop.glb', ...)`.
   - At 9:16 the frame is narrow (about 19° wide at fov 34; use fov 38–44 for wide army charges). Keep faces and key props out of the caption band (y about 950 to 1030 of 1280) and away from the frame edges.
6. **Stills.** From the project: `node render.mjs stills 1.5,6.8,14 stills`. Inspect the generated `stills/*.png` frames using `read_file` for every shot before running a full render.
7. **Render.** `node render.mjs video silent.mp4 30` (about 0.2 to 0.5 s a frame), then add the voice, level it and scale to 1080x1920:
   ```bash
   ffmpeg -i silent.mp4 -i audio/vo.wav -map 0:v -map 1:a -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -pix_fmt yuv420p -af "apad,loudnorm=I=-14:TP=-1.5" -c:a aac -b:a 192k -shortest <name>.mp4
   ```
8. **Hand over** the mp4 path.

For a live preview, serve the project (`python3 -m http.server 8000`) and open `index.html` (click to play with `audio.m4a`), or `index.html?t=14.5` for one frame.

## Style
- Bright blue studio sky, soft daylight, metal that reads as metal. Cartoon people are simple shapes with big expressive faces; keep them in proportion with the props.
- Slow motion on the impact, a short camera shake, sparks, juice splashes, and bloom on hot things. Keep impact VFX organic without circular rings around characters.
- Quick cuts on caption beats; one dip to black on the "But" turn. Captions are white, bold, 1 to 3 words.
