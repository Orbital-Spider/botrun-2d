# Botrun 2D — Procedural Road, Biomes, `EPB` Progression & Horde Rules

Read this file when working on terrain/chunk streaming, procedural road generation, water terrain (rivers, bridges/fords & ponds), Crossroads, Seeded Director events, Enemy Potency Budget (`EPB`), NPC stats/abilities, corpse loot chests, the Halls of Torment-style Survival Arena & `Traits/Talents` Chooser, or horde batching/throttling.
- For **Boss fights (`auto-run` lock & `#boss-hud`), Biome catalogs (`Sakura`, `Blood`, `Undead Forest`), modular static mini-locations, and Grave Robbing**, see [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md).
- For camp rest, gathering, and woodcutting rules, see [CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md).

> **Live vs Next-Up Status:** Seamless `3 × 1280×2048` (`2×`-wide) road treadmill, Seeded Director, Weird Deck, wide `2/3`-way Crossroads (`15s` reveal → `27.5s` music), `150`-mob / `600`-projectile `SpriteBatch`, `EPB` progression (Shopper, Mutations, Mu Golden Mobs), `0.6s` NPC specials, `0★–3★` Chests/Loot Bags, 3D Floating Weapon Cards & `+1..+3` Chaos Gem enchanting are **live**.
> Slices 8–18 (Multi-Biome/Skeletons/Leather-Metal/Mining → Seamless Main Menu & Auto-Save → Camp Crafting/Alchemy/`Back`/`Wings` → Water Terrain & Stardew Fishing → Shields & Elemental Staffs → Bosses & Forest Biomes → Survival Arena & `Traits/Talents` → Off-Road Secrets & Puzzles → Expanded Melee/Xbows/Black-Powder/Magitech → Lore, Story & Cutscenes) queue next in [GREAT_PLAN_SLICED.md](GREAT_PLAN_SLICED.md).

---

## Seamless Procedural Road, Biomes & Crossroads

### `2×`-Wide 3-Chunk Treadmill & 2D World-UV Ground
- Keep `3` flat shadow-receiving ground chunks (`3 × 1280×2048` ref px; road width unchanged at `~28–34px` radius around `x = 640`) rolling ahead (`[Behind]`, `[Current]`, `[Ahead]`).
- Paint a unified 2D world-UV dirt + smooth camp-to-road turnout + 360° pixel-art grass-tuft edge field (`21940b27`) across 16 slices (`128` rows/frame via WebGL2 `texSubImage2D` + time-sliced prop mounting).
- Clamp southward bow-kiting above `[Behind]`'s south edge, recycle the Goblin Trader ahead when far south (`> 1.5` chunks), show `Distance · Biome` in `#top-left`, and silently rebase world `Z` every `~20,000` units.

### Water Terrain: Rivers, Bridges/Fords & Ponds (`Slice 11`)
- **2D world-UV rivers, Camp-Companion Ponds & `2×` rarer wild lakes (`ground.ts`, `director.ts`):** `paintChunkSlice` paints meandering **rivers** (`~42%` of non-Crossroads chunks), **Camp-Companion Ponds** (`~58%` chance beside roadside camps), and **`2×` rarer standalone wild ponds** (`12%–14%`, or `5%` if a camp pond already spawned) across `small`/`medium`/`large`/`lake` up to `rx 218 × ry 168`.
- **Far-Edge Exploration Lakes & Narrow Manual Footpaths (`director.ts`, `ground.ts`):** `~55%` of standalone wild ponds roll as **far-edge Large/Lake basins** (`2–3` spots, `65%` guarded by a `2–3` mob pack) linked to the road by a **narrow winding manual-only dirt footpath** (`evalStubRoads` with `invHypot` uniform width + `prop-waystone` trailhead; ignored by `evalRoadX` auto-run).
- **Far-Wing River Fishing & Debris Spots (`prefabs.ts`):** Rivers also stamp `1–2` far-west (`x 78..330`) and `1–2` far-east (`x 950..1202`) exploration spots (`36%` Floating Debris chance) to reward walking along riverbanks off the road.
- **River-fed oxbows & curved tributaries (`ground.ts`, `director.ts`):** `~62%` of river-chunk basins connect directly via an oxbow bend or curved **tributary stream** (`evalTributaryDist`), smooth-min SDF unioned so Wang water tiles and `resolveWaterWalkable()` bank collision match 1:1.
- **Water tilesets, shading & shimmer:** Live `64×64` PixelLab Pro Wang Water Tilesets (`temperate-a`, `desert-c`, `snow-b`, `undead-c`) drive seamless wet bank transitions and biome-tuned water grain via `extractWaterPackFromSheet` (`wang_0` at `(128, 64)`), paired with `1`-draw-call animated shimmer glints across rivers, ponds/lakes, and tributaries (`WaterShimmerBatch`, keeping matte `StandardMaterial` invariants).
- **Road crossings, perimeter pathing & Wing water flight (`world.ts`, `main.ts`):** Bridges/fords span every river road crossing (Desert uses regular stones). Grounded actors route smoothly around ponds and across river crossings via `steerWaypointAroundWater()` + 2D SDF tangent shoreline sliding (`resolveWaterWalkable()`), fishing taps pick the nearest dry bank via 16-angle search, and **Humans wearing levitating `2★–3★` Wings fly unimpeded over water**.
- **Optional wild docks & rod posts (`director.ts`, `prefabs.ts`):** Starter Haven Pond keeps its guaranteed dock + `prop-rod-dock-b`, while wild ponds/lakes roll docks optionally (`0%/24%/38%/48%` by size) and rod posts rarely (`~20%` of docked wild ponds).
- **Anti-repeat dressing, sparse `50%` fishing spots & Floating Debris (`prefabs.ts`, `world.ts`):** `makeNoRepeatPicker` avoids consecutive duplicate shore props, and outer verges scatter native biome flora.
  - Fishing spots (`0–2`/pond by basin size & road distance, `2–3` hooked charges, `2.5–10m` size-scaled refresh) render flat at `50%` opacity (`alphaCutOff = 0`), with `~9%–26%` spawning as **Floating Debris** driftwood spots.

### Per-Bot Procedural Roads & Hand-Painted Hooks
- Every new Bot rolls `nextDistinctRunSeed` (stripping any stale `?seed=` lock on death) with meandering `Chunk 0+` road seams, varied Starter Haven, early Bandit Boss Camp (`Chunk 1` or `2`), seeded `2–3`-chunk Crossroads cadence, and seeded `Grasslands (2–3 ch.) → Meadow/Woodland/Deep Forest (4–5 ch.) → Randomized pockets`.
- Semi-procedural hooks in `game/experiment/data/authored-stamps.ts` blend `?editor`-painted roadside area stamps (`AUTHORED_AREA_STAMPS`) and full `2048`-row chunks (`AUTHORED_FULL_CHUNKS`) into procedural runs with footprint collision protection.

### Wide-Angle `2/3`-Way AFK-Safe Crossroads & Location Reveal
- Crossroads roll **3-way**, **2-way Y-split**, or **Side-branch** at steep `±420–460px` exit angles (`x = 180..1100`, with unchosen seam tapers) before curving smoothly into the next chunk.
- Signpost badges and toasts show **Direction + Difficulty/Type Color + Matching Pixel Icon + Name**:
  - `Main Road` (gold), `Haven Trail` (green fire), `Warlord's Pass` (crimson `hud/xr-skull.png`), `Wild Detour` (violet curio). Zero input auto-follows `Main Road`.
- After **`15s` of active running** down a committed Crossroad branch, a non-pausing **Dark Souls-style location banner (`#location-reveal`)** + solemn discovery stinger reveals the road/region title (e.g. `WARLORD'S PASS`).
- After **`~12.5s` more running (`27.5s` total)**, audio crossfades into that destination's unique chill medieval music track.

### Seeded Director, Ruined Farmsteads, Intentional Habitats & Bandit Traps
- `(RunSeed, ChunkIndex, BranchId)` alternates combat tension waves, quiet recovery stretches with guaranteed Camp/Firewood pity floors (`≤ 2`-chunk gap), set-piece stamps, and a `32%` shuffle-bag of weird events without back-to-back repeats:
  - Bandit-vs-Bear brawls, abandoned lit camps with food, coin-trail ambushes, **Decoy Traveler Camps** (`bandit_fake_camp` — smoldering fake camp w/ baited chest & snaring ambushers), **Spiked Highway Toll-Traps** (`bandit_roadblock_trap` — wagon choke w/ snare ambush), sieged Goblin Trader, and oddity duelists.
- **Crafty Roadside Bandit Poacher Snares (`prefabs.ts`, `director.ts`, `spawner.ts`):** `~34%` of Tension/Elite chunks (`chunk >= 2`) stamp a baited roadside trap pocket where stepping close snaps a slowing snare (`1.75s` slow scaled by `ccBreak`, `parry_clang` SFX, ring VFX, `"SNARED!"` pop) and springs hidden Bandit Trappers.
- **Rarer Escaped Farm Bunches & Abandoned Farmsteads:** Wild farm animals are `~3×` rarer on open roads (`≤ 1` bunch/chunk, never solo strays — spawning in escaped bunches of `4–6` poultry, `3–5` pigs, `2–4` cattle), while `~26%` of rural chunks stamp a crumbling fenced **Abandoned Farmstead** (`stampAbandonedFarmstead` — breached 4-sided wattle fences, barn lean-to, cart, scarecrow, straw, drops & `2` farm bunches).
- **Ecological Habitat Placement (`stampEncounterHabitat`):** Regular wild encounters anchor to matching micro-habitats (slimes/shrooms near damp banks/rocks, boars in dirt wallows, spiders by hollow logs, wolves near bones, bears in rocky lairs, bandits behind cover).
- Roadside camps sit off-road with subtle dirt turnouts (so the Bot never auto-runs into one), while **hidden off-road camps** spawn deeper in the wilderness with no turnout and a discovery reward (full camp rules in [CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md)).

---

## `EPB` PvE Progression, Shared 4-Stat NPCs & Enemy Specials

### Grounded Creature Strength & `2–3×` Slower Escalation
- **No invisible stat inflation:** A same-looking creature always keeps roughly the same natural strength (modest `±15–20%` variance), never secretly scaling to high levels that one-shot geared Bots.
- **Slower `2–3×` ramp:** Biome and encounter difficulty ramp **`2–3×` slower** along the road so early/mid builds have breathing room before deep-road threats.
- **How difficulty scales:**
  - Shift species mix toward tougher wildlife and scale pack `Count` up to natural species caps.
  - Introduce **18 visually distinct V3 creature variants** and **recolored Mutations** (always showing overhead mutation text above the HP bar).
  - Scale **Humanoids** via visibly better gear + higher `ENR`/EP to fuel their weapon specials.
- Chunks `0–2` stay gentle & sparse (`Chunk 0` **Starter Haven Runner's Hub** — large dirt plaza with lit multi-shelter camp, supplies, Mile-0 signpost, opposite-side Shrine, and dead-end trailhead origin for New Bots vs continuous incoming road for Saved Continue Bots — plus a mid-chunk roadside camp and solo wildlife; early **Bandit-Overrun Camp** with `Bandit Chieftain` Boss + Raiders blocking Camp Rest until liberated; later Tension/Elite chunks roll overrun camps & ambush defiles).

### Shared 4-Stat NPCs, Golden Mobs & Mutations
- **Shared stat engine (`stats.ts`):** Every NPC and animal runs `computeActorStats()` with all 8 expanded child stats, runtime **CC & Status Effects** (stun, slow/frost, bleed/burn/venom DoT), and `Accuracy → Crit → Dodge → Parry (1.05s COUNTER QTE on Bot, 6.5s horde CD) → Block`.
- **Mu Online-Style Golden Lucky Mobs (`GoldenMobPlugin`):**
  - Rare (`≤ 1` per stretch), rendered with a **24k metallic gold `MaterialPluginBase` shader** that strictly discards transparent sprite areas (`alpha < 0.45`).
  - Tuned with **very high HP (`~4×`) + low attack (`~0.45×`)** and guaranteed **rare `2★–3★` loot** (wearable gear, `Bronze`, `3.5×` gold & `3.2×` relic/Grace discovery).
- **Humanoid Virtual Shopper:** Bandits and Skeletons spend `Gear EPB` as virtual gold in the Shop roller (weapon priority → armor → 3-of-a-kind star combines up to `3★`, plus `ENR`/EP for specials), splitting Gear budget across `Count > 1` squads.
- **Visually marked Mutations & Bandit Leaders:**
  - Animals/monsters roll distinct recolors (plus subtle scale on `Alpha`) for **Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous/Spitter*, capped around `~1.3×–1.8×` baseline species strength).
  - Always display overhead **mutation text** above mutated mobs' HP bars and **Bandit Leader names** above Bandit Leaders' HP bars.

### Telegraphed NPC Weapon Specials
- Armed NPCs with enough `MaxEP` cast their equipped weapon's Special Ability (`Crushing Blow`, `Flurry Stab`, `Whirlwind Cleave`, Bow `Piercing Shot`) at **`~1.75×–2.5×` higher EP cost**, naturally gating specials behind `ENR` and `+EP` gear.
- Every enemy special plays a **`~0.6s` visible wind-up telegraph** (red ground danger zone/line + enemy cast bar + charge cue, scaled by `CastSpeed`).
- **Horde Cast Cap:** At most `2–3` simultaneous enemy special wind-ups on screen (prioritizing Leaders/Elites).

---

## `0★–3★` Corpse Chests, Animal Loot Bags & Pickup Rules

- **Armed enemies drop Chests; animals drop Loot Bags:**
  - *Armed humanoids/skeletons* bundle rolled gold, surviving gear, and scraps into a **`0★–3★` Chest** (`0★ Wooden` → `1★ Ironbound` → `2★ Red & Gold` → `3★ Prismatic`) tiered by total worn gear gold value.
  - *Animals & wildlife* drop a **`0★–3★` Loot Bag** (`Forager` → `Hunter` → `Prime` → `Alpha`, `LOOT` tag in Bag) holding **that exact killed creature's materials/food** (e.g., Chicken always yields `10–20 Feathers` + rolled `Egg`/`Raw Chicken`).
- **Batching, merging & white bubble auras:**
  - Ground containers batch in `1` draw call (`ContainerBatch`), **consolidate nearby same-category ground drops** into multi-parcel piles (`0★→3★` tier upgrade, zero lost loot), and cap translucent **white bubble auras** (`LootAuraBatch`) to the **nearest `10` containers** with crowd dimming.
- **Pickup (100% Bot close-range auto-grab + `Swipe / Tap` switch `[Experiment]`):**
  - The Bot collects **100%** of loot (gold, items, chests, and loot bags) it steps over or passes in close range (`≤ 68px` melee / `≤ 230px` bow) — never deliberately missing drops.
  - Active pickup supports `Swipe`, `Tap`, or `Both` (`MENU` switch `[Experiment]`). Dragging (`≥ 12px`) or touching a container triggers Loot Pickup without steering the Bot or canceling Bow draw; clean stationary taps (`< 16px`) steer or lock targets.
  - **Ambush bait chests (`coin_trail_ambush`):** Trapped event chests require stepping close (`≤ 56px`, inside the `76px` ambush trigger radius) — swiping over them from afar will not collect them, and tapping them from afar steers the Bot right up to spring the trap.
  - Collected Chests and Loot Bags stack closed in the **Bag** (external FIFO queues, `≤ 8` slots) and **open inside Inventory**.

---

## Mobile Horde & Bullet-Hell Ceiling (`[Experiment]`)

- **Target cap:** Up to **`150` on-screen mobs + `500–600` pooled projectiles** on `360×675` portrait phones at smooth FPS while preserving visible modular equipment.
- **Adaptive humanoid dressing (`ActorSheetPool ≤ 6`):**
  - Low counts (`≤ 6` visible) dress every Bandit/Skeleton in a unique random outfit.
  - Mid/late-game hordes share `4` pooled squad-template `ActorSheet`s batched per template while reserving `2` unique `ActorSheet` slots for Bosses, Leaders, and Golden Mobs.
- **Batching & Horde Governor:**
  - `SpriteBatch` shared mobs, ground containers (`≤ 10` visible white bubble auras + proximity merge), **damaged-only** HP bars, and a `600`-slot zero-GC `ProjectileSystem`.
  - Cap `192×64` floating damage texts (`≤ 24` with `0.15–0.28s` merge + static `"DODGE"`/`"MISS"` cache), use `4.5s` fast-level single-quad fallback, scale crowd particles, cap nearest crisp sun-shadow actors (`40` + `ContactShadowBatch` overflow), and limit combat SFX (`≤ 3 voices / 45ms`).

---

## "Halls of Torment"-Style Survival Arena & `Traits/Talents` Chooser (`Slice 14`)

- **Auto-run halt & enclosed arena clearing:** Entered via a dedicated Crossroads branch (`Trial Grounds` / `Torment Ring`) or cursed stone-circle landmark. **Northbound auto-run halts** inside a wide, boundary-clamped circular arena ringed by runestones, braziers, or palisades until the survival waves & Arena Champion are defeated.
- **Horde wave survival (`#arena-hud`):** Reuses the `150`-mob / `600`-projectile horde batcher to stream escalating `360°` perimeter waves (mixed biome mobs, Skeletons, ranged Spitters/Archers, elites, and a culminating Arena Champion) while the player freely kites in `360°` as the Bot auto-attacks and casts `W1`/`W2` & Parry `COUNTER!` QTEs.
- **`Traits/Talents` Chooser (`#trait-picker`):**
  - Reaching Arena wave or XP thresholds auto-pauses combat and presents a **3-card medieval pixel-art `Traits/Talents` Chooser** (`Choose 1 of 3` stackable ranks or keystone mutators keyed by combat tags: melee cleave/shockwave, projectile split/pierce, attack/move cadence, shield thorns/riposte, elemental proc spread, crit lifesteal/EP-on-hit, orbiting spectral blades).
  - `[Open]` Tune reroll cost and whether all `Traits/Talents` persist run-wide or `1` permanent Keystone Trait/Talent is kept per cleared Arena.
- **Victory & resumption:** Clearing the final wave / Arena Champion erupts a **Grand Arena Hoard** (`2★–3★` Chests, Chaos Gems, Gold, Trophy), drops the barrier, and smoothly resumes northbound auto-run.
