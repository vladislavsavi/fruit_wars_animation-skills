# Animation Skills for Antigravity

An **Antigravity plugin** (adapted from [artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills)) containing eleven skills that make 9:16 animations for reels, with no footage needed. Ask for `/map-route home to the gym, 2.8 km` (or describe the animation naturally) and the agent writes the spec, renders the animation on your own computer, and inspects the contact sheet against Instagram's safe area.

![The six skills, one frame each](docs/skills.jpg)

| Skill | What it makes | Try it with |
|---|---|---|
| `/zach-d-films` | **A 3D cartoon "what if" explainer.** Uses the built-in **Fruit Wars** 3D GLB library (4 warriors + 12 halved variants, 7 modular commander gear/shield pieces, easter-egg bystander `donkey` with `hat_donkey`, 6 garden weapons, 3 upgraded lush garden arenas (`garden_beds`, `orchard_courtyard`, `berry_meadow`) with wind-swaying flora, 9 garden props including 3 new landmarks (`scarecrow`, `garden_well`, `beehive` with bees), and 4 trees) in three.js with slow-motion impacts, sparks, juice splashes, procedural facial expressions, and captions timed to your voiceover, plus a reusable 4-face macro intro bumper pipeline. | `Could Apple survive the Garden Axe?` |
| `/stick-figure` | **A stick-figure explainer reel.** A bright cartoon world, stick people with big faces, whip transitions, 1 to 2 word captions, and music and sound effects made in code. Comes with a finished 37 s example. | `Why did pirates wear eye patches?` |
| `/minimalistic-graphics` | **Black-and-white line art.** Hairline steps rise, one white dot hops up them and gets an orbit at the top, with one quiet line of text. | `Every step feels small until you look back` |
| `/map-route` | **A 3D map route.** A white city, a route that draws itself while the camera follows, a pin drop, an ETA that counts down and a destination card. | `Home to the gym, 2.8 km` |
| `/breakdown` | **A 3D exploded view.** A phone comes apart layer by layer, and every part gets a leader line and a label. | `My phone, every part labelled` |
| `/graph` | **A minimal line graph.** A smooth line draws itself, and one big number counts up with its tip. Black on white, or white on black. | `0 to 100K followers in 9 months` |

See them moving: **[novitckii.com/resources/animation-skills](https://novitckii.com/resources/animation-skills/)**

### 5 animation styles

![The five styles, one frame each: low-poly, minecraft, zach-3d-films, kurzgesagt, dan-koe](docs/five-styles.jpg)

| Skill | What it makes | Try it with |
|---|---|---|
| `/low-poly` | **PS1-era low-poly 3D.** Chunky pixels, wobbly vertices, dithering and small yellow captions. The built-in scene: a dog waits on a station platform, a train comes and goes, and he is still there in the snow. | `The dog who waited at the station for 10 years` |
| `/minecraft` | **A blocky voxel build.** A cottage builds itself block by block on a grassy hill, the chimney slams in and the windows light up. Every texture is drawn in code. | `Build a tiny cottage block by block` |
| `/zach-3d-films` | **The 3D cartoon explainer.** The same Fruit Wars three.js engine as `/zach-d-films`, under the name from the reel. | `Could Apple survive the Garden Axe?` |
| `/kurzgesagt` | **Flat-vector space.** Glowing planets with a dark crescent, twinkling stars and bright label tags. The built-in scene stacks every planet, to scale, between Earth and the Moon. | `Do all the planets fit between Earth and the Moon?` |
| `/dan-koe` | **Black-and-white line art.** One dot grows into a hairline tree that splits in two at every step, and the tips light up. | `One choice, then the next` |

See them moving: **[novitckii.com/resources/animation-styles](https://novitckii.com/resources/animation-styles/)**

## Install & Local Development

You need **ffmpeg**, **Node.js 18+**, and **Python 3.9+** (Python **3.10–3.13** is required for the local Kokoro voice and Parakeet word-timing models).

### Windows (PowerShell)

1. Install prerequisites if missing:
   ```powershell
   winget install --id Gyan.FFmpeg -e
   winget install --id Python.Python.3.12 -e
   winget install --id OpenJS.NodeJS.LTS -e
   ```
2. Sync this project into `~/.gemini/config/plugins/animation-skills` and install rendering dependencies (`three.js`, Playwright, GSAP, HyperFrames):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```
   Add `-Voice` to also create `kit\.venv` and download the offline Kokoro TTS + Parakeet alignment models (~1 GB, once):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1 -Voice
   ```
   After editing files in your local project folder, run `.\install.ps1 -SkipSetup` to sync your changes into Antigravity without touching already-installed `kit\` dependencies (`node_modules`, `.venv`, `models`, `vendor`).

### macOS / Linux

```bash
brew install ffmpeg node        # if you don't have them
./install.sh                    # links plugin to ~/.gemini/config/plugins/animation-skills + runs kit/setup.sh
./install.sh --voice            # also installs Kokoro + Parakeet (~1 GB of models, once)
```

If IPv6 stalls on your network on macOS/Linux, `ANIM_IPV4=1 ./install.sh` forces IPv4 downloads. On macOS/Linux, `~/.gemini/config/plugins/animation-skills` is symlinked directly to the project folder so edits take effect live.

## Use

Open Antigravity in any workspace and ask:

```
/graph 0 to 100K followers in 9 months: 1.2K, 2.1K, 3.4K, 5K, 9K, 24K, 51K, 78K, 100K
/map-route home to the gym, 2.8 km, 9 minutes
/minimalistic-graphics every step feels small until you look back
/breakdown my phone, label it like a joke
/stick-figure why did pirates wear eye patches?
/zach-d-films could ancient armour stop an arrow? (my voiceover is ~/Downloads/vo.m4a)
/low-poly the dog who waited at the station for 10 years
/minecraft build a tiny cottage block by block
/kurzgesagt do all the planets fit between Earth and the Moon?
/dan-koe one choice, then the next
```

**The quick ones** (`/graph`, `/minimalistic-graphics`, `/map-route`, `/breakdown`, `/dan-koe`, `/kurzgesagt`, `/low-poly`, `/minecraft`) work from a small JSON spec. The agent writes `name.<skill>.json`, runs the skill's `build.py`, and you get `name.<skill>.mp4` (1080x1920, 30 fps) plus `name.<skill>.sheet.jpg`, a contact sheet with Instagram's safe area marked. The 2D ones render in about 10 seconds, the 3D ones in about 1.5 minutes.

**The two engines** (`/stick-figure`, `/zach-d-films`, also called `/zach-3d-films`) are full explainer reels. The agent copies the example project, drafts the script with you, generates or imports the voiceover, times every caption to it, writes the shots in code, inspects stills, and renders.

## Fruit Wars Lore (4 Factions Fighting for the Garden)

The plugin ships with a canonical lore bible ([lore/FRUIT_WARS_LORE.md](lore/FRUIT_WARS_LORE.md) and [lore/factions.json](lore/factions.json)) so any skill can generate faction war stories, campaign routes, battle stats, or 3D army clashes:

- **Apple Legion (`#D93829`)** — *Apple Orchard*: disciplined heavy infantry phalanxes (`garden_axe`, `stick`).
- **Lemon Syndicate (`#F2C94C`)** — *Sour Wastes*: fast shock raiders and flankers (`garden_shears`, `glass_bottle`, `garden_axe`).
- **Pear Vanguard (`#7CB342`)** — *Fertile Hills*: fortified terrace engineers (`hoe`, `rake`).
- **Plum Shadow Clan (`#7B3FA0`)** — *Misty Lowlands*: guerrilla fog ambushers (`garden_shears`, `glass_bottle`, `stick`).

Contested zones: sunny **Garden Beds** (`garden_beds`), **Orchard Courtyard** (`orchard_courtyard`), **Berry Meadow** (`berry_meadow`), plus 6 garden sideline props (`wheelbarrow`, `watering_can`, `clay_pot`, `compost_crate`, `garden_bucket`, `garden_hose`).

## How it's built

```
plugin.json                     Antigravity plugin manifest
assets/logo.svg                 Plugin icon
install.ps1 / install.sh        Links this folder into ~/.gemini/config/plugins/animation-skills & runs kit setup
skills/<name>/SKILL.md          Instructions the agent follows: steps, spec, taste rules
skills/<name>/build.py          spec.json -> template.html -> HyperFrames -> mp4   (all quick skills)
skills/<name>/template.html     Animation template (GSAP, or three.js for 3D)
skills/stick-figure/engine/     Canvas engine, voice + timing tools, make.ps1 / make.sh, pirate template
skills/zach-d-films/engine/     three.js engine + Fruit Wars GLB assets (warriors, squads, weapons, garden arenas, props, trees)
lore/FRUIT_WARS_LORE.md         Canonical 4-faction lore, Garden strategic map, and per-skill story generators
lore/factions.json              Machine-readable faction territories, accent colors, weapons, and heights
kit/anim.py                     Shared builder: fill template, render, snapshots, contact sheet
kit/words.py                    Word timings for a voiceover (Parakeet, local)
kit/setup.ps1 / kit/setup.sh    One-time dependency setup
```

To add a quick skill, copy a folder like `skills/graph`, update `SKILL.md` (`name` must match the folder name), `template.html` (read the spec from `const SPEC = __SPEC__`), and `DEFAULTS` in `build.py`.

## Community add-ons

- [castfig](https://github.com/BarakBurger/castfig) by BarakBurger gives `/stick-figure` more than one body: builds, outfits, hairstyles, beards, glasses, animals and pets, on top of the same rig. It loads after `chars.js` and changes nothing else. A 3D version for `/zach-d-films` comes with it.

## Credits

- Original skills and engines by [Artem Novitckii](https://novitckii.com) ([claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills)). MIT licensed.
- [HyperFrames](https://github.com/heygen-com/hyperframes) by HeyGen renders the quick skills.
- [three.js](https://threejs.org) draws the 3D, [GSAP](https://gsap.com) drives the 2D animation and [Playwright](https://playwright.dev) runs the engines' headless Chrome. They are installed at setup, not included here.
- The free voice is [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) and the word timings come from NVIDIA's Parakeet through [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). The models are downloaded at setup, not included here.
- The fonts are Inter, Inter Tight, Poppins, JetBrains Mono, Montserrat and Lora, all under the SIL Open Font License 1.1 (see the `OFL-*.txt` files in `kit/fonts`).
- `/zach-d-films` is named after the style of short it makes. It isn't affiliated with Zack D. Films.
