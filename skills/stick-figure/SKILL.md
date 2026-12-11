---
name: stick-figure
description: Makes a code-animated stick-figure explainer reel (9:16, optimal 30–60s Shorts, up to 3 min supported) from a question or topic. A bright cartoon world with thick outlines, stick people with big white heads and faces, constant camera motion, whip transitions, 1 to 2 word captions, a playful underscore and cartoon sound effects, all generated in code and timed to the English voiceover word by word. Use when the user asks for /stick-figure, a stick-figure, stickman or cartoon "what if" explainer.
---

# /stick-figure

```
┌──────────────────────┐
│   ☀      ☁           │  bright sky, sea, props drawn in code
│      ◯   ◯           │  stick people with big white heads, expressive faces
│     /|\ /|\          │
│     / \ / \  🛢       │
│     eye patch        │  1-2 word captions, lowercase, ~70% down
└──────────────────────┘
```

A worked example comes with it: `engine/template` is a finished 37 s reel, "What if pirate eye patches had nothing to do with missing eyes?"

## First use
Resolve `SKILL_DIR` to the directory containing this `SKILL.md` file, `ENGINE` to `<SKILL_DIR>/engine`, and `KIT` to `<SKILL_DIR>/../../kit`.

**Windows (PowerShell):**
```powershell
$ENGINE = (Resolve-Path "$SKILL_DIR\engine").Path
$KIT = (Resolve-Path "$SKILL_DIR\..\..\kit").Path
if (-not (Test-Path "$KIT\.venv\Scripts\python.exe") -or -not (Test-Path "$KIT\models") -or -not (Test-Path "$KIT\node_modules\playwright")) {
  powershell -ExecutionPolicy Bypass -File "$KIT\setup.ps1" -Voice
}
$PY = "$KIT\.venv\Scripts\python.exe"
$env:NODE_PATH = "$KIT\node_modules"
```
To test the worked example on Windows: `Copy-Item -Recurse "$ENGINE\template" .\pirate; powershell -ExecutionPolicy Bypass -File "$ENGINE\make.ps1" .\pirate`.

**macOS / Linux (bash):**
```bash
ENGINE="$SKILL_DIR/engine"
KIT=$(python3 -c 'import os,sys;print(os.path.realpath(os.path.join(sys.argv[1],"..","..","kit")))' "$SKILL_DIR")
[ -x "$KIT/.venv/bin/python" ] && [ -d "$KIT/models" ] || bash "$KIT/setup.sh" --voice   # ~1 GB of voice models, once
PY="$KIT/.venv/bin/python"; export NODE_PATH="$KIT/node_modules"
```
To test the worked example on macOS/Linux: `cp -r "$ENGINE/template" ~/reels/pirate && bash "$ENGINE/make.sh" ~/reels/pirate`.

Needs ffmpeg, Node.js 18+, and Python 3.10–3.13 (for Kokoro voice + Parakeet alignment).

## How it fits together
A reel is one folder:
- `script.json`: the voiceover, one sentence per entry.
- `captions.json`: optional text swaps for captions (`{"twenty five": "25"}`).
- `web/shots.js`: the shot list. Each shot is `SHOTS.push({start, end, tr, draw(ctx, lt, t)})` in seconds of the voiceover; `lt` is time inside the shot, `tr` is the transition out (`'whip'` or `'cut'`).
- `web/lib.js` (easing, keyframes `kf`, shapes, text), `web/chars.js` (the stick rig `drawStick`, hats, faces, arm IK, the eye patch), `web/env.js` (sky, clouds, sea, ships, deck, barrels, cannon, lantern, below deck), `web/main.js` (whip blur, vignette, grain, captions). Add new props to `env.js` or a new `env2.js` (list it in `web/index.html`).
- `audio.py`: music and SFX, all synthesised in code and placed in voiceover seconds.

`make.ps1` (Windows) / `make.sh` (macOS/Linux) makes the voice, aligns every word (`audio/words_new.json`), mixes the sound, renders the shots in parallel and writes `<folder>/<folder name>.mp4`.

**Timing:** `audio/words_ref.json` is the voice the shots were timed against. When the voice changes but the words don't, `make.ps1` / `make.sh` warps the shots onto the new take, so a new recording needs no edits. If the script changes, delete `audio/words_ref.json` (the next take becomes the reference) and re-time `shots.js`.

## Steps
1. **Script (High-Retention Kinetic Pacing, `30–60 s` Optimal Shorts, Up to `3 min`, English-Only Voiceover).** Aim for **`90 to 185` short, punchy English words** for a `30–60 s` Short (`12–26` rapid-fire sentences at ~`2.9–3.2` words/s, zero dead air; longer scripts up to `180 s` supported when needed): an instant 2.0 s *in media res* "what if" hook, common belief shattered, curiosity loops every 8–12 s around "But", escalating examples, the detailed mechanism, and a sharp payoff answering the hook. Show it to the user before animating.
2. **Facts.** Check every claim with sources. Hedge theories ("scientists think").
3. **Folder.** Copy `"$ENGINE/template"` to `<reel>` (`Copy-Item -Recurse "$ENGINE\template" <reel>` on Windows, or `cp -r "$ENGINE/template" <reel>` on macOS/Linux), then empty its `audio/` and replace `script.json` (and `captions.json`).
4. **Voice & Duration Check (`>= 27.0 s`, Optimal `30–60 s`).** Always generate/use **English voiceover** unless the user provides a different take: `"$PY" "$ENGINE/tools/tts_kokoro.py"` (free) or the user's own recording, or ElevenLabs with `ELEVENLABS_API_KEY` (`"$PY" "$ENGINE/tools/tts_elevenlabs.py" audio/vo_el.mp3`). Put the take at `audio/vo.wav`, verify duration with `ffprobe` matches your target (`30–60 s` ideal for Shorts retention and avoiding `> 1 min` Content ID global blocks), then `"$PY" "$ENGINE/tools/align.py" audio/vo.wav` and read the word times in `audio/words_new.json`.
5. **Shots (`22–45+` Hyper-Dynamic Micro-Cuts for `30–60 s`).** Rewrite `web/shots.js`: **`22 to 45+` rapid setups (`0.8 to 1.7 s` each)**, the climax mechanism shot slightly longer (`2.0–2.6 s`); never hold a static setup. Cut on caption beats and trigger a visual pattern interrupt (`'whip'` transition, reaction cut, zoom punch, or impact flash) every `1.5–2.5 s`. Start the hook in action on frame 1. Keep faces and key props out of the caption band (y about 1250 to 1420) and inside Instagram's safe area (x 100 to 980, y 220 to 1500).
6. **Stills.** From the folder (with `NODE_PATH` pointing to `$KIT/node_modules`): `node "$ENGINE/tools/render.js" stills 1.5,4.2,9.0` writes `stills/`. Inspect the generated `stills/*.jpg` images using `read_file` at the busiest moments and fix framing/clipping before a full render.
7. **Sound.** Edit the cues in `audio.py` against the word times.
8. **Build.**
   - Windows: `powershell -ExecutionPolicy Bypass -File "$ENGINE\make.ps1" <reel>` (pass `-Voice kokoro|elevenlabs|<file>`, `-Workers 8`, `-AudioOnly`).
   - macOS / Linux: `bash "$ENGINE/make.sh" <reel>` (keeps `audio/vo.wav`; pass `kokoro`, `elevenlabs` or a file to replace it; `WORKERS=8`, `AUDIO_ONLY=1`).
9. **Hand over** `<reel>/<name>.mp4`.

## Style
- Captions: Poppins Bold, white with a dark outline, 1 to 2 words, lowercase, no punctuation (`capText()` in `main.js` does it; digits and `%` stay). No em dashes anywhere on screen.
- Bright saturated palette, ink outlines (`#221c22`), soft contact shadows, slow push-ins with handheld drift, whip transitions with motion blur. An impact is a burst, a shake and a flash.
- SFX sit under the voice (gain about 0.38). The music is a quiet plucked underscore, ducked under the voice, never a loud loop at the start.

## Fruit Wars lore
When making a Fruit Wars war-chronicle reel (or when the user asks about the fruit factions without providing custom copy), read `<SKILL_DIR>/../../lore/FRUIT_WARS_LORE.md` and `<SKILL_DIR>/../../lore/factions.json` via `read_file` for canonical faction names, territories, generals vs. soldiers, tactics, and plot hooks. **Headwear & immunity rules:** characters drawn wearing helmets, crowns, or hats represent **army generals**, **only 1 character per faction** may wear a helmet, crown, or hat (rank-and-file soldiers are always bare-headed), and **generals must never have limbs severed or be sliced in half**. **Donkey rule:** if the Donkey appears in the background, he is **never mentioned** in the voiceover or captions.
