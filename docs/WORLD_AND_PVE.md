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
- **2D world-UV rivers & ponds (`ground.ts`):** `paintChunkSlice` paints meandering **rivers** and roadside/wilderness **ponds** with wet bank transitions (sand/pebbles/mud → deep medieval water) plus lightweight animated shimmer/ripple glints (keeping matte `StandardMaterial` invariants).
- **Road crossings & collision:** Wherever a road or Crossroad meets a river, `director.ts`/`prefabs.ts` stamps a **wooden plank/stone bridge or shallow cobble ford** so northbound auto-run crosses smoothly and actors path cleanly around pond & deep-river footprints.
- **Pond scenery assets (`3`-candidate V3 Pro gate):** Dress pond clearings with reeds/cattails, lily pads, mossy shoreline stones, weathered wooden fishing docks/jetties, sunken logs, and animated splashing **Fishing Spot** rings (full fishing rules in [CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md)).

### Per-Bot Procedural Roads & Hand-Painted Hooks
- Every new Bot rolls `nextDistinctRunSeed` (stripping any stale `?seed=` lock on death) with meandering `Chunk 0+` road seams, varied Starter Haven, early Bandit Boss Camp (`Chunk 1` or `2`), seeded `2–3`-chunk Crossroads cadence, and seeded `Grasslands (2–3 ch.) → Meadow/Woodland/Deep Forest (4–5 ch.) → Randomized pockets`.
- Semi-procedural hooks in `game/experiment/data/authored-stamps.ts` blend `?editor`-painted roadside area stamps (`AUTHORED_AREA_STAMPS`) and full `2048`-row chunks (`AUTHORED_FULL_CHUNKS`) into procedural runs with footprint collision protection.

### Wide-Angle `2/3`-Way AFK-Safe Crossroads & Location Reveal
- Crossroads roll **3-way**, **2-way Y-split**, or **Side-branch** at steep `±420–460px` exit angles (`x = 180..1100`, with unchosen seam tapers) before curving smoothly into the next chunk.
- Signpost badges and toasts show **Direction + Difficulty/Type Color + Matching Pixel Icon + Name**:
  - `Main Road` (gold), `Haven Trail` (green fire), `Warlord's Pass` (crimson `hud/xr-skull.png`), `Wild Detour` (violet curio). Zero input auto-follows `Main Road`.
- After **`15s` of active running** down a committed Crossroad branch, a non-pausing **Dark Souls-style location banner (`#location-reveal`)** + solemn discovery stinger reveals the road/region title (e.g. `WARLORD'S PASS`).
- After **`~12.5s` more running (`27.5s` total)**, audio crossfades into that destination's unique chill medieval music track.

### Seeded Director & Weird Event Deck
- `(RunSeed, ChunkIndex, BranchId)` alternates combat tension waves, quiet recovery stretches with guaranteed Camp/Firewood pity floors (`≤ 2`-chunk gap), set-piece stamps, and a `~5–10%` shuffle-bag of weird events without back-to-back repeats:
  - Bandit-vs-Bear brawls, abandoned lit camps with food, coin-trail ambushes/shrines, sieged Goblin Trader, and oddity NPCs.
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
