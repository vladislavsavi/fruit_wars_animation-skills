---
name: zach-d-films
description: Makes a 3D cartoon "what if" explainer reel (9:16, minimum 1m 10s / 70–90+ s) in the style of Zack D. Films-type videos, using the Fruit Wars 3D GLB character, weapon, gear, arena, and garden environment library in three.js. Includes Fruit Warriors (Apple, Lemon, Pear, Plum + 12 halved slice variants), 7 commander gear/shield/hat pieces, 6 garden weapons, 3 vibrant garden arenas (`garden_beds`, `orchard_courtyard`, `berry_meadow`), 9 garden props (`wheelbarrow`, `watering_can`, `clay_pot`, `compost_crate`, `garden_bucket`, `garden_hose`, `scarecrow`, `garden_well`, `beehive`), 4 fruit trees, collision resolution, slow-motion impacts, sparks, juice splashes, English voiceover + garden ambience, 4-face intro bumper, and 1 to 3 word captions timed to the voiceover. Use when the user asks for /zach-d-films, a 3D cartoon explainer, a "could X stop Y" or "what if" short with Fruit Wars characters and props.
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

A worked Fruit Wars pilot example comes with it: `engine/` is a compact 18 s (`6-shot`) technical demo, "Fruit Wars: The Battle for the Garden" (elevated 16-warrior 4-army march across `berry_meadow`, 18-warrior charge across sunny `garden_beds`, frontline general duel in `orchard_courtyard` with rose pergola arch + bunting + greenhouse and `timeWarp` + sparks + `juiceSplash` + `glowSprite`, Pear & Plum flank ambush in `berry_meadow`, bullet-time slice into `lemon_halved_1` with Donkey watching, and 28-warrior 4-legion courtyard rally). **Rule for all new episodes/reels:** `engine/`'s 18 s demo is strictly a compact reference sample — **every newly scripted reel MUST be longer than 1 minute, minimum `1 minute 10 seconds` (`DURATION >= 70.0 s` main story, `>= 72.8 s` total after prepending `assets/intro_bumper.mp4`)** unless the user explicitly asks for a shorter clip. It ships without its voiceover, so you synthesize or supply an English voiceover. Not affiliated with Zack D. Films; "the style" means the format: a question, a misconception, a "But" twist, escalating examples, a mechanism, and a payoff.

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
| `src/assets.js` | **Fruit Wars GLB loader, skeletal animation, collisions & grounding.** `MODEL_MANIFEST` (48 `.glb` files under `assets/models/`), `preloadAssets(keys)`, `surfaceY(terrain, x, z)`, `cloneModel(key, opts)`, `makeFruitWarrior(kind, {height})` (17 skeletal clips via `.animate(clip, t, {speed, loop, blendFrom, blend})` with dynamic per-frame `Foot_L`/`Foot_R` ground clamping, `bodyRadius`/`fullRadius` collision bounds on `root.userData`, procedural facial rig `warrior.updateFace(t, { mood, blinkSeed, lookX, lookY })`), `.attachWeapon(...)` / `warrior.attachCrown(...)` / `warrior.attachShield(...)` locked into commander sockets (`WeaponSocket_R`, `WeaponSocket_L`, `CrownSocket`, `ShieldSocket_L`), `.placeOn(terrain, x, z, rotY)`), `makeSliceableWarrior(kind, {variant, height, weapon, weaponScale})` (`updateSlice(t, tImpact, {..., splitDirs})` swaps animated warrior into physics-tumbling halves and drops the held weapon cleanly away via optional `splitDirs`), `makeHalvedFruit(kind, variant, {height})`, `makeSquad(kind, {count, columns, spacing, soldierHeight, includeGeneral, generalHeight, weapon, generalWeapon})` (enforces safe inter-warrior spacing and supports `maxDist` frontline melee transitions in `updateBattle(t, {mode, terrain, advanceSpeed, maxDist, heading, basePos})`), `makeDonkey({height})` (articulated Garden Donkey easter-egg bystander with `bodyRadius`/`fullRadius`, `.placeOn(terrain, x, z, rotY)`, `.attachHat(...)`, and `.watch(t, {terrain, x, z, lookAt, bodyOffsetYaw, reactTime, blink, seed})` including explicit eyelid `blink` parameter in `0..1`), `resolveCollisions(actors, {terrain, padding, iterations, useFullRadius})` (pairwise XZ separation across characters, squads, props, and donkeys), `makeWeapon(kind, {scale, length})`, `makeGear(kind, {scale})` (`helm_apple`, `helm_lemon`, `helm_pear`, `helm_plum`, `shield_wood`, `shield_potlid`, `hat_donkey`), `makeArena(kind, {targetWidth})` (`garden_beds`, `orchard_courtyard`, `berry_meadow` with animated wind-swaying `*SwayFlora` meshes via `arena.updateEnv(t)`, plus legacy `colosseum` / `open_field`), `makeGardenProp(kind, {height, scale})` (`wheelbarrow`, `watering_can`, `garden_bucket`, `garden_hose`, `clay_pot`, `compost_crate`, plus landmark props `scarecrow`, `garden_well`, `beehive` with animated `BeehiveBees`, with `.placeOn(terrain, x, z, rotY)`), `makeTree`. |
| `src/props.js` | Weapon shorthands (`gardenAxe`, `gardenShears`, `glassBottle`, `hoe`, `rake`, `stick`), garden prop shorthands (`wheelbarrow`, `goldenWateringCan`, `clayPot`, `compostCrate`, `gardenBucket`, `gardenHose`, `scarecrow`, `gardenWell`, `beehive`, `hoofprintTrail(arena, points, { color, size, count })`), gear shorthand/builders including `makeGear` and `makeGardenProp`, plus VFX (`glowSprite`, `sparks`, `juiceSplash`, `streak`, `shadow`, `box`). |
| `src/anim.js` | `kf` keyframes, easings, `range`, `cam(fov)`, `place(camera, pos, look)`, `shake`, `impactShake`, `timeWarp(t, slowStart, slowEnd, slowFactor)`, `ikArm`. |
| `src/textures.js` | Deterministic `rng` and radial `glowTexture` used by VFX sprites and sparks. |
| `src/main.js` | Preloads `REQUIRED_ASSETS`, sets up renderer, sky/horizon lighting, optional atmospheric fog + drifting ground mist via `makeStage({ fog })` and `scene.setFog(...)`, depth of field, bloom, grade, and `window.renderAt(t)`. |

## Steps
1. **Script (Mandatory `>= 1 min 10 s` / `70+ s`, English-Only Voiceover).** Read `<SKILL_DIR>/../../lore/FRUIT_WARS_LORE.md`, `<SKILL_DIR>/../../lore/STORY_LOG.md` (season arc, episode statuses, canon facts) and `<SKILL_DIR>/../../lore/factions.json` via `read_file` when creating Fruit Wars stories; after rendering an episode, update its status and add new canon facts to `STORY_LOG.md` (use canonical faction territories, generals vs. soldiers, commander helmets/shields, doctrines, and signature weapons; showcase armies with `makeSquad`). Draft `script.json` in crisp **English only** (unless the user explicitly provides custom non-English copy), aiming for **`185 to 230` words** (`18–25` punchy sentences at ~2.4–2.6 words/s) so the spoken story runs **`>= 70.0 s` (`1 min 10 s` minimum; `>= 72.8 s` total with the `2.80 s` 4-face intro)** unless the user explicitly asks for a shorter reel. Structure it across 6 tight narrative beats (never pad thin fluff — advance the tactical plot):
   - *Beat 1 (`0–10 s`, ~25–30 words):* Hook in action ("If you… / Could…") + immediate stakes.
   - *Beat 2 (`10–22 s`, ~30–35 words):* Common misconception, faction territory & tactical setup.
   - *Beat 3 (`22–38 s`, ~40–45 words):* Opening clash, army movement & escalating counters.
   - *Beat 4 (`38–52 s`, ~35–40 words):* The `"But"` twist (ambush, betrayal, terrain hazard; pair with a `FADES` dip to black).
   - *Beat 5 (`52–64 s`, ~30–35 words):* Slow-motion mechanism / decisive duel impact.
   - *Beat 6 (`64–75+ s`, ~25–30 words):* Aftermath, Donkey clue, payoff answering the hook & episode cliffhanger. Check all facts.
2. **Project.** Copy the engine to a new folder (`<project>` must not exist yet) and link the shared packages:
   ```bash
   cp -R "$SKILL_DIR/engine" <project> && ln -s "$KIT/node_modules" <project>/node_modules
   ```
   Write the script into `<project>/script.json` as a list of sentences.
3. **Voice & Duration Gate (`>= 70.0 s`).** Always generate **English-only voiceover** (unless the user explicitly provides custom voice audio; convert custom takes with `ffmpeg -i <take> -ac 1 -ar 44100 <project>/audio/vo.wav`). Use `kokoro_orchestral_audio.py` inside the engine (`--build-new` for new episodes or `--remix-existing` to remix existing VO stems) for local **Kokoro ONNX multi-speaker dialogue** (`voiceCast` in `<SKILL_DIR>/../../lore/factions.json`) mixed cleanly with **Kevin MacLeod's orchestral soundtrack `Clash_Defiant.mp3`** (`kit/music/`, CC BY 4.0 attribution required on publication) and soft garden ambience, producing `audio/main_mix.wav`, `audio/vo_meta.json`, `audio/captions.json`, and `audio.m4a` plus clean `assets/intro_bumper.mp4` audio (`render_clean_intro_audio` using `Clash_Defiant.mp3` + 4 soft thumps). Wait for `ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 audio/main_mix.wav`: **if duration `< 70.0 s` (and the user did not request a shorter clip), expand the script with additional escalation/plot beats and re-synthesize until duration is `>= 70.0 s`**! Save `audio.m4a` (`main.js` plays that file).
4. **Captions.** Use `audio/captions.json` / `audio/vo_meta.json` generated directly by `kokoro_orchestral_audio.py` (or `words.py` + `captions.py`) to populate `CAPTIONS` and `DURATION` in `src/shots.js`. Set `FADES` around your "But" cut (the example dips at 6.2 s), or `[]`.
5. **Shots (`18–26` Dynamic Shots for `70–90+ s`).** Plan **`18 to 26` distinct shots (`2.5 to 4.2 s` per shot)** across a `70+ s` reel, cutting on caption beats and keeping each scene lively — **never** stretch 5–6 static setups to 12+ seconds each to hit 70 s. Make the mechanism/climax duel slightly longer (~4.5–5.5 s). List every asset key your shots instantiate in `REQUIRED_ASSETS` at the top of `src/shots.js` (so only needed `.glb` files are preloaded). Write one function per shot, varying arenas (`berry_meadow`, `garden_beds`, `orchard_courtyard`), camera angles (`orbitPos`, low-angle tracking, roll accents), poses, landmarks (`scarecrow`, `gardenWell`, `beehive`), and faction moods (`updateFace`), and list them in `SHOTS` with `start` and `end` times up to `DURATION` (`>= 70.0 s`; delete unused sample functions).
   - `update(t)` must depend only on `t`: a render can start in the middle of a shot.
   - Always ground characters and armies using `warrior.placeOn(arena, x, z, rotY)` or `squad.updateBattle(t, { terrain: arena, ... })` so feet sit strictly on top of the floor (`surfaceY`).
   - Drive actions with real skeletal clips (`warrior.animate('SwingHeavy', t, ...)` / `'Walk'` / `'Jump'` / `'Hit'` / `'Knockdown'`) and attach weapons created with default `makeWeapon` / `gardenAxe()` proportional scale (`1:1` handle grip without arbitrary `{length}` overrides unless intentionally resizing) via `warrior.attachWeapon(...)` into `WeaponSocket_R` / `WeaponSocket_L`.
   - Prevent character intersections in every animated frame: call `resolveCollisions([warriorA, warriorB, squad1, squad2, donkey], { terrain: arena, padding: 0.14 })` at the end of `update(t)`, pass `maxDist` to `squad.updateBattle(...)` so charging armies stop at the frontline to fight, and pass directional `splitDirs` to `updateSlice(...)` so sliced halves fly away from the attacker rather than clipping through them.
   - Use `makeSliceableWarrior` for clean bullet-time splits paired with `timeWarp`, `juiceSplash`, `sparks`, `glowSprite`, and `impactShake`.
   - For hit/impact VFX, use `juiceSplash`, `sparks`, `glowSprite`, and `impactShake`. Do **NOT** use circular ring overlays (`rippleOverlay`, `dustRing`, `slashArc`) around struck fruit warriors.
   - Prefer colorful garden battlegrounds (`garden_beds`, `orchard_courtyard`, `berry_meadow`) dressed with sideline garden props (`wheelbarrow`, `wateringCan`, `goldenWateringCan`, `clayPot`, `compostCrate`, `gardenBucket`, `gardenHose`) positioned outside character lanes (`userData.collisionFixed = true`), large dynamic scenes (`makeSquad` with 6–12 soldiers per side, low-angle tracking cameras `y ≈ 0.9–1.5`, and speed ramps) rather than static 2-figure shots. On `berry_meadow`, `arena.setPondLevel(level)` (`0..1`) animates the pond draining into cracked brown mud, and wooden bridge walkers (`X ∈ [-9.8, -2.6], Z = -5.60`) should stay between handrails (`Z ∈ [-5.76, -5.44]`) and sample max deck height across plank gaps. On `orchard_courtyard`, `arena.setFactionFlags(['apple', 'pear'])` recolors the pergola bunting onto allied faction colors (`null` restores all 4 neutral colors). Pass `fog: { color, density, mistOpacity }` to `makeStage(...)` or call `scene.setFog(...)` for stealth/ambush episodes (`buildGroundMist` automatically clears close-up camera sightlines within `1.6–3.8 m`).
   - Keep camera corridors unobstructed (`|z| <= 11.0`, on the `-Z` front side of the 30x30 garden arenas) so fences or pergola columns never block the lens.
   - Occasionally place the Fruit Wars easter-egg bystander donkey (`makeDonkey`, `'donkey'` in `REQUIRED_ASSETS`, wearing `donkey.attachHat('hat_donkey')`) in the background of `2–4` shots across a `70+ s` episode (not every shot, kept within the narrow 9:16 background frustum `|x| <= 1.5` at `z ≈ -4..-5` so he isn't clipped off-screen) using `donkey.watch(t, { terrain, x, z, lookAt })` so he quietly stands on the sidelines and watches the battle unfold.
   - Custom extra `.glb` models can be placed under `assets/models/` and loaded via `cloneModel('./assets/models/my_prop.glb', ...)`.
   - At 9:16 the frame is narrow (about 19° wide at fov 34; use fov 38–44 for wide army charges). Keep faces and key props out of the caption band (y about 950 to 1030 of 1280) and away from the frame edges.
6. **Stills.** From the project: `node render.mjs stills 1.5,6.8,14 stills`. Inspect the generated `stills/*.png` frames using `read_file` for every shot before running a full render.
7. **Render & Prepend 4-Face Intro Bumper.** `node render.mjs video silent.mp4 30` (for `>= 70 s` at `30 fps`, ~2100+ frames; render in timed segments `[from] [to]` if helpful), mix voiceover + arena environment SFX and scale to `1080x1920`, then prepend the mandatory `2.80 s` 4-face macro bumper (`Lemon → Apple → Pear → Plum → 1.00 s black screen`):
   ```bash
   ffmpeg -i silent.mp4 -i audio/vo_mixed.wav -map 0:v -map 1:a -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -pix_fmt yuv420p -af "apad,loudnorm=I=-14:TP=-1.5" -c:a aac -b:a 192k -shortest main_voiced.mp4
   node prepend_intro.mjs main_voiced.mp4 <name>.mp4
   ```
   Verify the final `<name>.mp4` duration with `ffprobe` is **`>= 72.8 s`** (longer than 1 minute, minimum `1m 10s` main episode + `2.80 s` intro).
8. **Hand over** the mp4 path.

For a live preview, serve the project (`python3 -m http.server 8000`) and open `index.html` (click to play with `audio.m4a`), or `index.html?t=14.5` for one frame.

## Style
- Bright blue studio sky, soft daylight, metal that reads as metal. Cartoon people are simple shapes with big expressive faces; keep them in proportion with the props.
- Slow motion on the impact, a short camera shake, sparks, juice splashes, and bloom on hot things. Keep impact VFX organic without circular rings around characters.
- Quick cuts on caption beats; one dip to black on the "But" turn. Captions are white, bold, 1 to 3 words.
