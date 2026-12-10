# Fruit Wars — Lore Bible & Strategic Map of the Garden

> **Core Premise (Война за Огород):**  
> Four distinct fruit species (**Apple, Lemon, Pear, Plum**) are warring military factions fighting for territorial control of **the Garden (Огород)**. Every species is not a lone mascot, but an entire **army** made up of **rank-and-file soldiers (солдаты)** and commanding **generals (генералы)** fighting across 26 contested regions.
>
> **Story arc & episode log:** see [STORY_LOG.md](STORY_LOG.md) — Season 1 «Последний урожай», recurring characters, canon facts, and engine backlog. Read it before writing any Fruit Wars reel and append new canon after each finished episode.

---

## 1. Strategic Map of the Garden (26 Regions)

```text
               [ NORTH: FERTILE HILLS / Плодородные холмы ]
               Pear Vanguard (Грушевый Авангард) — #7CB342
               Terraces, irrigation trenches, watchtowers
                                   │
   [ WEST: APPLE ORCHARD ]         ▼         [ EAST: SOUR WASTES ]
   Apple Legion (#D93829) ──► [ THE OPEN FIELD ] ◄── Lemon Syndicate (#F2C94C)
   Яблоневый сад               Центральный луг       Кислые пустоши
   Phalanx & border walls         │                  Fast blitzkrieg raids
                                  ▼
                          [ THE COLOSSEUM ]
                       Арена споров генералов
                                  ▲
                                  │
               [ SOUTH: MISTY LOWLANDS / Туманные низины ]
               Plum Shadow Clan (Сливовый Клан) — #7B3FA0
               Foggy compost trenches, ambush crossings
```

### Contested Battlegrounds (3D Assets)
| Location | 3D Asset Key | Narrative Role |
|---|---|---|
| **Sunny Garden Beds** | `garden_beds` | Contested vegetable patch with raised timber beds (pumpkins, cabbages, carrots, tomatoes, eggplants), white picket fence, tall sunflowers, red garden shed, glass greenhouse, and animated wind-swaying flora (`*SwayFlora`). |
| **Orchard Courtyard** | `orchard_courtyard` | Sunlit cobbled patio framed by a blooming Rose Pergola Arch with 4-faction bunting flags, sunlit greenhouse behind, sunflowers, berry planters, and swaying flora — where rival generals duel and legions rally. |
| **Berry Meadow** | `berry_meadow` | Lush meadow clearing beside a turquoise lily-pad pond with wooden footbridge, cattail reeds, raspberry & blueberry bushes, cozy garden shed, and swaying flora — ideal for strategic marches and flank ambushes. |
| **Garden Landmarks & Props** | `scarecrow`, `garden_well`, `beehive` (with animated `BeehiveBees`), `wheelbarrow`, `watering_can`, `clay_pot`, `compost_crate`, `garden_bucket`, `garden_hose` | Landmark props and game-accurate garden gear (`makeGardenProp`) placing iconic sentinels, water sources, and buzzing apiaries across the battlefield. |
| **Commander Gear & Shield Modular Assets** | `helm_apple`, `helm_lemon`, `helm_pear`, `helm_plum`, `shield_wood`, `shield_potlid`, `hat_donkey` | Modular gear and armor sets (`makeGear`) attachable to commanders and bystanders (`warrior.attachCrown`, `warrior.attachShield`, `donkey.attachHat`), endowing each faction with distinct heraldry (Apple Roman crimson crest, Lemon spiked brass circlet, Pear copper goggle cap, Plum shadow crescent headband, Donkey straw sun-hat). |
| **Legacy Arenas** | `open_field`, `colosseum` | Classic neutral dirt field and stone colosseum arenas preserved for backward compatibility. |

---

## 2. Faction Dossiers

### 1) Apple Legion — Яблочный Легион (`apple`)
- **Territory:** **Apple Orchard (Яблоневый сад)** — dense western groves with wooden palisades and shaded supply roads (`apple_tree`).
- **Accent Color:** `#D93829`
- **Doctrine & Tactics:** Disciplined heavy infantry. Fights in tight shield-wall / phalanx formations, holds choke points at all costs, and absorbs enemy charges before counter-striking.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Stoic frontline troopers holding formations (`stick`, `garden_axe`).
  - *Generals (`generalHeight: 1.65`):* Honor-bound commanders (e.g., *General Crisp / Генерал Крисп*, *Marshal Pippin*) who lead from the front with heavy `garden_axe` blows.
- **Signature Weapons:** `garden_axe`, `stick`
- **Strengths / Weaknesses:** Unmatched staying power in pitched battles; vulnerable to fast flanking raids (`lemon`) and fog ambushes (`plum`).
- **Key Rivalry:** Defends the Orchard borders against Lemon blitzes and Plum infiltration.

### 2) Lemon Syndicate — Лимонный Синдикат (`lemon`)
- **Territory:** **Sour Wastes (Кислые пустоши)** — sun-scorched eastern badlands of citrus dust and exposed ridges (`lemon_tree`).
- **Accent Color:** `#F2C94C`
- **Doctrine & Tactics:** High-speed shock raiders. Relies on aggressive blitzkrieg charges, rapid flanking maneuvers, and overwhelming first strikes before defenders can set their lines.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Fast skirmishers and shock chargers (`garden_shears`, `glass_bottle`).
  - *Generals (`generalHeight: 1.65`):* Fiery, impatient field commanders (e.g., *Commander Zest / Командор Цедра*, *Captain Citron*) who strike first and ask questions never.
- **Signature Weapons:** `garden_shears`, `glass_bottle`, `garden_axe`
- **Strengths / Weaknesses:** Devastating opening momentum; loses cohesion in prolonged siege warfare against fortified terrain (`pear`).
- **Key Rivalry:** Launches relentless border raids into the Apple Orchard and tries to crack Pear hillside trenches.

### 3) Pear Vanguard — Грушевый Авангард (`pear`)
- **Territory:** **Fertile Hills (Плодородные холмы)** — terraced northern slopes, irrigation canals, and stone-and-earth fortifications (`pear_tree`).
- **Accent Color:** `#7CB342`
- **Doctrine & Tactics:** Fortified defense engineers. Builds trenches, terraced ramparts, and elevated firing lines; uses terrain and patience to exhaust reckless attackers before sweeping downhill.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Sapper infantry and polearm defenders (`hoe`, `rake`).
  - *Generals (`generalHeight: 1.65`):* Calculating strategist-engineers (e.g., *Warden Bosc / Страж Боск*, *General Bartlett*) who treat every battle like a structural blueprint.
- **Signature Weapons:** `hoe`, `rake`
- **Strengths / Weaknesses:** Nearly impenetrable on high ground (`open_field` ridges, hill terraces); slower to redeploy when outflanked from the misty lowlands (`plum`).
- **Key Rivalry:** Holds the northern terraces against Lemon shock columns and hunts Plum scouts crossing the canals.

### 4) Plum Shadow Clan — Сливовый Клан (`plum`)
- **Territory:** **Misty Lowlands (Туманные низины)** — southern marshy basins, damp compost trenches, and twilight reed crossings (`plum_tree`).
- **Accent Color:** `#7B3FA0`
- **Doctrine & Tactics:** Guerrilla ambushers & infiltrators. Strikes from fog, splits enemy supply lines, uses deception and asymmetrical night raids rather than open-field attrition.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Quiet scouts, saboteurs, and ambush squads (`garden_shears`, `glass_bottle`, `stick`).
  - *Generals (`generalHeight: 1.65`):* Cunning shadow marshals (e.g., *Marshal Damson / Маршал Тернов*, *Whisper-General Prune*) who win battles before the enemy knows they started.
- **Signature Weapons:** `garden_shears`, `glass_bottle`, `stick`
- **Strengths / Weaknesses:** Deadly in fog, narrow crossings, and surprise attacks; struggles in broad daylight open-field slugfests against Apple phalanxes.
- **Key Rivalry:** Sabotages Apple supply convoys and slips past Pear watchtowers under cover of lowland mist.

### Neutral Bystander / Easter Egg — The Garden Donkey (`donkey`)
- **Territory:** Any sideline of the Garden (first spotted watching *Garden Run / L01*).
- **Role:** A tall (~2.4 m), completely unbothered bystander belonging to no faction who occasionally appears in the background of battles, calmly turning his head and flicking his ears while watching the fruit armies fight.

---

## 3. Story & Script Generators per Skill

> **Production Format Standard (`>= 1 min 10 s` / `70+ s` Minimum):**
> Every new Fruit Wars reel authored from these skills must be **longer than 1 minute — minimum `1 minute 10 seconds` (`vo.wav >= 70.0 s` main story, `>= 72.8 s` total with the mandatory `2.80 s` 4-face intro bumper)** unless the user explicitly asks for a shorter clip:
> - **English-only voiceover:** `185–230` English words (`18–25` punchy sentences across 6 narrative beats: *Hook → Setup & Doctrine → Opening Clash → "But" Twist/Ambush → Slow-Mo Mechanism → Aftermath & Cliffhanger*), gated via `ffprobe` (`vo.wav >= 70.0 s`) before alignment.
> - **Dynamic pacing:** **`18–26` distinct 3D shots (`2.5–4.2 s` each)** plus `2–4` Donkey cameos and arena-aware garden ambience mixed under the voice.

When the user asks for a Fruit Wars reel (or asks for a reel involving the fruit characters/world without custom copy), pull factions, territories, generals/soldiers, and accent colors from this file and `factions.json`:

| Skill | How to Use Fruit Wars Lore |
|---|---|
| **`/zach-d-films`** & **`/zach-3d-films`** | Full 3D war explainers, general duels, or tactical *"What if..."* tests (`"Could an Apple phalanx stop a Lemon blitz?"`, `"Why did the Plum Clan win the Fog Ambush?"`). Use `makeSquad` for armies (soldiers behind a taller general) + `makeFruitWarrior` / `makeSliceableWarrior` for close-up impacts, with `garden_beds`, `orchard_courtyard`, `berry_meadow`, garden props (`makeGardenProp`), and faction trees. |
| **`/map-route`** | Military marches, supply convoys, or flank raids between Garden zones (e.g., `"Apple Orchard to Open Field, 2.8 km"`), using the attacking faction's `accent` hex and Garden landmarks in `places`. |
| **`/graph`** | War campaign analytics: territories captured across the 26 regions, legion headcount growth, border raids per month, or harvest reserves. |
| **`/breakdown`** | Tactical anatomy/dossier of a faction weapon, war shield, or border outpost (`6` crisp specs or dry soldier humor). |
| **`/low-poly`** | Atmospheric frontline vignette: a lone fruit sentinel guarding a border outpost as seasons pass or battle arrives. |
| **`/dan-koe`** & **`/minimalistic-graphics`** | Quiet tactical philosophy from a Fruit General (`"one border held." / "then the orchard."` or `"every trench dug." / "until the hill holds."`). |
| **`/kurzgesagt`** | Scale & logistics explainers comparing the 4 armies, territory sizes, or orchard supply math across the 26 regions. |
| **`/stick-figure`** | Fast-paced war-chronicle explainers (*"Why did the Pear Vanguard build terraces instead of walls?"*) with voiceover + sound effects. |
| **`/minecraft`** | Block-by-block construction of a faction border watchtower, orchard gate, or hilltop fort (`"stone by stone"` / `"bastion."`). |
