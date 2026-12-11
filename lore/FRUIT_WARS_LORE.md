# Fruit Wars — Lore Bible & Strategic Map of the Garden

> **Core Premise (Война за Огород):**  
> Four distinct fruit species (**Apple, Lemon, Pear, Plum**) are warring military factions locked in a perpetual **4-way free-for-all (всегда все против всех)** for territorial control of **the Garden (Огород)**. Every species is not a lone mascot, but an entire **army** made up of **rank-and-file soldiers (солдаты)** and commanding **generals (генералы)** fighting across 26 contested regions. While two factions may occasionally strike a **brief, opportunistic alliance (недолговечный союз)** to stop a common threat or spring a trap, **no alliance ever lasts** — self-interest and betrayal always pull the Garden back into four-way war.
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
| **Commander Gear & Shield Modular Assets** | `helm_apple`, `helm_lemon`, `helm_pear`, `helm_plum`, `shield_wood`, `shield_potlid`, `hat_donkey` | Modular gear and armor sets (`makeGear`) attachable to commanders and bystanders (`warrior.attachCrown`, `warrior.attachShield`, `donkey.attachHat`), endowing each faction's sole general with distinct heraldry (Apple Roman crimson crest, Lemon spiked brass circlet, Pear copper goggle cap, Plum shadow crescent headband, Donkey straw sun-hat). **Strict Headwear Rule:** characters wearing hats, helmets, or crowns are **army generals**, and **only 1 character per faction** may wear a helmet, crown, or hat (soldiers are always bare-headed). |
| **Legacy Arenas** | `open_field`, `colosseum` | Classic neutral dirt field and stone colosseum arenas preserved for backward compatibility. |

---

## 2. Faction Dossiers

> **Canonical Diplomacy Rule (Все против всех и недолговечные союзы):**
> - **Permanent 4-Way Free-for-All:** Every faction (**Apple, Lemon, Pear, Plum**) is always an enemy of every other faction. There are no permanent allies or fixed teams.
> - **Short-Lived Tactical Alliances:** Factions **may temporarily team up** (e.g., Apple + Pear holding a choke point, or Pear + Plum setting an ambush) when convenience or survival demands it, **but these pacts are strictly brief and fragile** — they regularly fracture mid-campaign or even mid-battle through backstabs, broken truces, and sudden shifts back to everyone-against-everyone combat.
>
> **Canonical Headwear & General Immunity Rules (Строгие правила генералов):**
> - **Characters wearing hats, helmets, or crowns are exclusively army generals** (`генералы армий`).
> - **Strictly only 1 character per faction** may wear a helmet, crown, or hat (`helm_apple`, `helm_lemon`, `helm_pear`, `helm_plum` — or any hat/crown).
> - **Rank-and-file soldiers (`soldiers`) NEVER wear helmets, crowns, or hats** — they are always bare-headed.
> - **General Immunity (Неприкосновенность генералов):** Generals **must NEVER have their limbs severed and must NEVER be sliced in half**. Only bare-headed rank-and-file soldiers may be sliced or dismembered.
> - In any scene/shot, if a faction's general is spawned standalone alongside a background squad of the same faction, the background squad **must** omit its general (`includeGeneral: false`) so there is never more than 1 headwear-wearing character per faction.

### 1) Apple Legion — Яблочный Легион (`apple`)
- **Territory:** **Apple Orchard (Яблоневый сад)** — dense western groves with wooden palisades and shaded supply roads (`apple_tree`).
- **Accent Color:** `#D93829`
- **Doctrine & Tactics:** Disciplined heavy infantry. Fights in tight shield-wall / phalanx formations, holds choke points at all costs, and absorbs enemy charges before counter-striking.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Stoic bare-headed frontline troopers holding formations (`stick`, `garden_axe`). Never wear helmets, crowns, or hats.
  - *General (`generalHeight: 1.65`, **sole headwear bearer** — `helm_apple`):* Honor-bound commander (*General Crisp / Генерал Крисп*) who leads from the front with heavy `garden_axe` blows. Only 1 Apple character wears a helmet/crown/hat.
- **Signature Weapons:** `garden_axe`, `stick`
- **Strengths / Weaknesses:** Unmatched staying power in pitched battles; vulnerable to fast flanking raids (`lemon`) and fog ambushes (`plum`).
- **Key Rivalry:** Fights **all three rival factions** along the Orchard borders — bracing against Lemon blitzes, Plum night raids, and Pear terrace pushes (any tactical truce with Pear or others is always temporary).

### 2) Lemon Syndicate — Лимонный Синдикат (`lemon`)
- **Territory:** **Sour Wastes (Кислые пустоши)** — sun-scorched eastern badlands of citrus dust and exposed ridges (`lemon_tree`).
- **Accent Color:** `#F2C94C`
- **Doctrine & Tactics:** High-speed shock raiders. Relies on aggressive blitzkrieg charges, rapid flanking maneuvers, and overwhelming first strikes before defenders can set their lines.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Fast bare-headed skirmishers and shock chargers (`garden_shears`, `glass_bottle`). Never wear helmets, crowns, or hats.
  - *General (`generalHeight: 1.65`, **sole headwear bearer** — `helm_lemon`):* Fiery, impatient field commander (*Commander Zest / Командор Цедра*) who strikes first and asks questions never. Only 1 Lemon character wears a helmet/crown/hat.
- **Signature Weapons:** `garden_shears`, `glass_bottle`, `garden_axe`
- **Strengths / Weaknesses:** Devastating opening momentum; loses cohesion in prolonged siege warfare against fortified terrain (`pear`).
- **Key Rivalry:** Raids **every neighbor** across the Garden — slamming into Apple shield walls, Pear hilltop trenches, and Plum ambushes (even brief opportunistic pacts with Plum or others inevitably end in betrayal).

### 3) Pear Vanguard — Грушевый Авангард (`pear`)
- **Territory:** **Fertile Hills (Плодородные холмы)** — terraced northern slopes, irrigation canals, and stone-and-earth fortifications (`pear_tree`).
- **Accent Color:** `#7CB342`
- **Doctrine & Tactics:** Fortified defense engineers. Builds trenches, terraced ramparts, and elevated firing lines; uses terrain and patience to exhaust reckless attackers before sweeping downhill.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Bare-headed sapper infantry and polearm defenders (`hoe`, `rake`). Never wear helmets, crowns, or hats.
  - *General (`generalHeight: 1.65`, **sole headwear bearer** — `helm_pear`):* Calculating strategist-engineer (*Warden Bosc / Страж Боск*) who treats every battle like a structural blueprint. Only 1 Pear character wears a helmet/crown/hat.
- **Signature Weapons:** `hoe`, `rake`
- **Strengths / Weaknesses:** Nearly impenetrable on high ground (`open_field` ridges, hill terraces); slower to redeploy when outflanked from the misty lowlands (`plum`).
- **Key Rivalry:** Defends its northern terraces against **all three rival armies** — exhausting Lemon shock columns, out-maneuvering Plum infiltrators, and clashing with Apple phalanxes whenever temporary tactical pacts expire.

### 4) Plum Shadow Clan — Сливовый Клан (`plum`)
- **Territory:** **Misty Lowlands (Туманные низины)** — southern marshy basins, damp compost trenches, and twilight reed crossings (`plum_tree`).
- **Accent Color:** `#7B3FA0`
- **Doctrine & Tactics:** Guerrilla ambushers & infiltrators. Strikes from fog, splits enemy supply lines, uses deception and asymmetrical night raids rather than open-field attrition.
- **Hierarchy (Soldiers vs. Generals):**
  - *Soldiers (`soldierHeight: 1.30`):* Quiet bare-headed scouts, saboteurs, and ambush squads (`garden_shears`, `glass_bottle`, `stick`). Never wear helmets, crowns, or hats.
  - *General (`generalHeight: 1.65`, **sole headwear bearer** — `helm_plum`):* Cunning shadow marshal (*Marshal Damson / Маршал Тернов*) who wins battles before the enemy knows they started. Only 1 Plum character wears a helmet/crown/hat.
- **Signature Weapons:** `garden_shears`, `glass_bottle`, `stick`
- **Strengths / Weaknesses:** Deadly in fog, narrow crossings, and surprise attacks; struggles in broad daylight open-field slugfests against Apple phalanxes.
- **Key Rivalry:** Plays **all three other factions** against one another — sabotaging Apple convoys, slipping past Pear watchtowers, and double-crossing Lemon raiders after brief, self-serving truces.

### Neutral Bystander / Easter Egg — The Garden Donkey (`donkey`)
- **Territory:** Any sideline of the Garden (first spotted watching *Garden Run / L01*).
- **Role:** A tall (~2.4 m), completely unbothered silent bystander belonging to no faction who occasionally appears in the background of battles, calmly turning his head and flicking his ears while watching the fruit armies fight.
- **Strict Unmentioned Rule:** **NEVER mention, name, or acknowledge the Donkey in the voiceover script or on-screen captions** — he simply appears silently in the background of a few shots.

---

## 3. Story & Script Generators per Skill

> **Production Format Standard (`30–60 s` High-Retention Shorts Target, Up to `3 min` Supported):**
> Shorts of **any length up to 3 minutes** are eligible for Shorts monetization, while **`30–60 s` (`27–57 s` main story + `2.80 s` 4-face intro bumper)** is the **optimal target** for maximum audience retention and avoiding `> 1 min` Content ID global blocks (longer `60–180 s` episodes remain supported whenever a deeper story requires it):
> - **High-tempo English-only voiceover:** `90–185` punchy English words for a `30–60 s` Short (`12–26` urgent sentences at brisk `2.9–3.2` words/s with tight `0.08–0.12 s` gaps across 5–6 kinetic beats: *Instant 2.0 s Hook → Multi-Faction Clash → Temporary Pact → Sudden Betrayal / "But" Twist → Slow-Mo Mechanism & `hitBurst` → Explosive Aftermath & Cliffhanger*), verified with `ffprobe` (`vo.wav >= 27.0 s`).
> - **Hyper-dynamic micro-cuts (`22–45+` shots for `30–60 s`):** **`0.8–1.6 s` average per shot** (normal cuts strictly `<= 2.0 s`, slow-mo `timeWarp` impact cuts `2.0–2.6 s`, pattern interrupt every `1.5–2.5 s`) with continuous camera velocity (whip-pans, low-angle sprint tracking, orbit snaps, FOV punches `32 → 48`, Dutch tilt accents), simultaneous background skirmishes (zero static talking heads or dead pauses), colorful `makeSquad` / `animateDuel` combat choreography, `1–3` Donkey reaction cameos, and arena-aware garden ambience mixed under the voice.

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
