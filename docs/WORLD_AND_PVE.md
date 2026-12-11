# Botrun 2D — Procedural Road, Biomes, `EPB` Progression & Horde Rules

Read this file when working on terrain/chunk streaming, procedural road generation, biomes, Crossroads, Seeded Director events, Enemy Potency Budget (`EPB`), NPC stats/abilities, corpse loot chests, or horde batching/throttling. Keep under `32 KB` / `500 lines` (`< 500 chars/line`).

> **Live vs Next-Up Status:** `150`-mob / `600`-projectile horde `SpriteBatch` engine, shared expanded `4-Stat` + CC/DoT + **Parry `⚔ COUNTER!` QTE** engine, unified **`EPB` progression** (Virtual Shopper, `1★–3★` Beast Mutations, Lucky Treasure Mobs, consolidated pack drops), **`~0.6s`-telegraphed NPC weapon specials**, `0★–3★` Chests & Loot Bags, and rhythmic hold woodcutting are **live**.
> The live world loops 3 `640×3648` Meadow→Forest chunks; Slices 6–8 (seamless 3-chunk road treadmill & Crossroads, 3D weapon cards & `+1..+3` enchants, and multi-biome Skeletons/mining) queue next.

## Seamless Procedural Road, Biomes & Crossroads

- **3-chunk treadmill (zero sections):** Keep `3` flat shadow-receiving ground chunks (`3 × 640×2048` ref px, `~15 MB` total ground VRAM) rolling ahead of the Bot (`[Behind]`, `[Current]`, `[Ahead]`), painting `64×64` Wang/autotiles + continuous spline road + set-piece stamps across 4–6 frames.
  - Clamp southward bow-kiting above `[Behind]`'s south edge, recycle the Goblin Trader ahead when far south, show `Distance · Biome` in `#top-left`, and silently rebase world `Z` every `~20,000` units.
- **Biomes & dual-atlas cap:** Meadow → Forest → future **Desert** (amber dust haze, sand streaks), **Snow** (snowfall, cold mist carved by warm campfires), and **Undead** (low green/violet crypt mist + modular-armored Skeletons). Crossfade borders over `512–1024 px` and keep at most `2` Scenery Atlases (`Current` + `Incoming`) in VRAM.
- **AFK-safe Crossroads:** `640×1024` fork stamps present **Main**, **Easier/Safe**, **Harder/Elite**, or **Mystery/Sidequest** branches (`~6–8s` signpost approach) before curving back toward `x ≈ 320` on the next chunk. **Zero input automatically follows Main Road** so unattended semi-idle runs never stall.
- **Seeded Director & Weird Event Deck:** `(RunSeed, ChunkIndex, BranchId)` alternates combat tension waves, quiet recovery stretches with guaranteed Camp/Firewood pity floors, set-piece stamps, and a `~5–10%` shuffle-bag of weird events (Bandit-vs-Bear brawls, abandoned lit camps with food, coin-trail ambushes/shrines, sieged Goblin Trader, oddity NPCs) without back-to-back repeats.
- **World Gathering (Auto-Spawning Pop-ups + Single-Tap) & Woodcutting Minigame:**
  - **Sparse Auto-Spawning Pop-ups & Single-Tap Walk-to-Gather (no minigame):** Out of combat, the game automatically shows sparse category-varied gather pop-ups (`≤ 3` nearby) over curated spots; **tapping** one walks the Bot over to gather **Yellow / Dry Grass Tufts** (`Dry Grass`; green grass & flowers excluded), **Firewood Stacks** (`Firewood`, shrinks stack), or **Small Loose Stones (`32×32`)** (`Stone`; boulders stay left for future mining).
  - **Axe-Gated Woodcutting & Ore Mining:** **Only when owning an Axe** (equipped or in Bag), nearby Trees spawn axe pop-ups; tapping opens **"Slash-the-Notch"** (`8 / 12 / 18` bars; timed beats repeating on one side across `2×`-thick `±3°` lines, switching sides **`1 / 2 / 3` times max** — **swipe quick & hold `0.36s` at end ring**: **Green** `+2` / **White** `+1` / **Red** `-1` Miss → 3D topple). **Ore Veins** `[Slice 8]` open **"Peck-the-Vein"**.

## `EPB` PvE Progression, Shared 4-Stat NPCs & Enemy Weapon Specials

- **Controllable `EPB` curve & sparse short-road pacing:** Distance × branch multiplier sets encounter `EPB` across weighted profiles (*Solo Champion*, *Elite Duo/Trio*, *Patrol*, *Loot Squad*, *Swarm*, *Bullet-Hell*). While running on the current 3-chunk test stretch (before Slice 6's long road), road spawns stay **short-road sparse** (`11` spaced solo/duo slots) plus **1 Bandit-Overrun Camp** (`Bandit Chieftain` Boss + `3` Raiders; blocks Camp Rest until liberated).
- **Shared expanded 4-stat engine (`stats.ts`):** Every NPC and animal runs on the exact same parent/child stat system as the Bot — including all 8 expanded children (`Level`: `CCchance`; `PWR`: `PierceCount`, `CCduration`, `EfctChance`, `CCbreak`; `SPD`: `CastSpeed`; `ENR`: `EfctDuration`, `AbilityRegen`, plus subtle `LCK` proc nudges).
  - Includes a shared runtime **CC & Status Effect hook** (stun, slow/frost, burn/bleed/poison DoT) and multi-roll defense: `Accuracy → Crit → Dodge (0 dmg) → Parry (0-dmg weapon deflect, rare early, scales primarily with SPD > Level; pops circular ~1.05s COUNTER instant-crit QTE on Bot, 6.5s horde CD) → Block (reduced dmg, nerfed SPD reflex scaling)`.
- **Mu Online-Style Golden Lucky Mobs (`GoldenMobPlugin`):** Rare (`≤ 1` per stretch). Rendered with a **24k metallic gold `MaterialPluginBase` shader** that strictly discards transparent sprite areas (`alpha < 0.45`), tuned with **very high HP (`~4×`) + low attack (`~0.45×`)**, and guaranteed **rare `2★–3★` loot** (wearable gear, `Bronze`, `3.5×` gold & `3.2×` relic/Grace discovery).
- **Humanoid virtual Shop vs beast mutations:**
  - *Humanoids (Bandits, Skeletons):* Spend `Gear EPB` as virtual gold in the Shop roller (weapon priority → armor → 3-of-a-kind star combines up to `3★`), splitting Gear budget across `Count > 1` squads.
  - *Animals / Monsters:* Spend `Gear EPB` on `0★–3★` natural **Mutations/Affixes** (*Alpha* `+HP/size`, *Rabid* `+SPD/atkSpeed`, *Hardened* `+Block`, *Venomous/Spitter* ranged projectiles).
- **NPC Weapon Abilities (`~0.6s` telegraph + horde cap):**
  - Armed NPCs can cast their equipped weapon's Special Ability (`Crushing Blow`, `Flurry Stab`, `Whirlwind Cleave`, Bow `Piercing Shot`) at **`~1.75×–2.5×` higher EP cost**, naturally gating specials behind `ENR` and `+EP` gear.
  - Every enemy special plays a **`~0.6s` visible wind-up telegraph** (red ground danger zone/line + enemy cast bar + charge cue) so the player can dodge or react.
  - **Horde Cast Cap:** At most `2–3` simultaneous enemy special wind-ups on screen (prioritizing Leaders/Elites).

## `0★–3★` Corpse Chests, Animal Loot Bags & Pickup Rules

- **Armed enemies drop Chests; animals drop Loot Bags (with white bubble aura & SFX):**
  - *Armed humanoids/skeletons* bundle their rolled gold, surviving gear, and scraps into a **`0★–3★` Chest** (`0★ Wooden` → `1★ Ironbound` → `2★ Red & Gold` → `3★ Prismatic`) tiered by total worn equipment gold value.
  - *Animals & crafting wildlife* drop a **`0★–3★` Loot Bag** (`Forager` → `Hunter` → `Prime` → `Alpha`, `LOOT` tag in Inventory) holding **that exact killed creature's materials/food** — e.g., killing a Chicken always yields a Loot Bag containing `10–20 Feathers` (plus rolled `Egg` / `Raw Chicken`), never empty or unrelated loot.
  - Dropped Chests and Loot Bags batch in 1 draw call (`ContainerBatch`), **consolidate nearby same-category ground drops** into multi-parcel piles (`0★→3★` tier upgrade, zero lost loot), and cap visible **white bubble auras** (`LootAuraBatch`) to the **nearest `10` containers** with crowd dimming so mobile fillrate stays fast.
- **Pickup (`50%` Bot auto-grab + `Swipe / Tap` switch `[Experiment]`):**
  - Left unattended, **the Bot randomly collects `50%` of chests and loot bags** it passes so idle runs still earn steady supplies while active play earns `100%`.
  - Active player pickup supports **Swiping** and/or **Tapping** (`MENU` toggle to test `Swipe`, `Tap`, or `Both` `[Experiment]`). Dragging (`≥ 12 px`) or touching a container enters Loot Pickup without steering the Bot or canceling Bow draw; clean stationary taps still steer or lock targets.
- **Open inside Inventory (Bag):** Collected Chests and Loot Bags go **closed into the Bag** (stacking cleanly by container type & `0★–3★` tier while queuing each killed mob's exact rolled drops) and are **opened by the player inside Inventory**.

## Mobile Horde & Bullet-Hell Ceiling (`[Experiment]`)

- **Target cap:** Up to **`150` on-screen mobs + `500–600` pooled projectiles** on `360×675` portrait phones at smooth FPS without losing visible modular equipment.
- **Adaptive humanoid dressing (`ActorSheetPool ≤ 6`):** Low counts (`≤ 6` on screen) dress every Bandit/Skeleton in a unique random outfit; mid/late-game hordes share `4` pooled squad-template `ActorSheet`s batched per template while reserving `2` unique `ActorSheet` slots for Bosses, Leaders, and Treasure Mobs.
- **Batching & Horde Governor:** `SpriteBatch` shared mobs, ground containers (`≤ 10` visible bubble auras + proximity parcel merge), **damaged-only** HP bars, and a `600`-slot zero-GC `ProjectileSystem`; cap `192×64` floating texts (`≤ 24` with `0.15–0.28s` merge + static `"DODGE"`/`"MISS"` cache), full 3D level-up cylinders with `4.5s` fast-level single-quad fallback, scale crowd particles, cap nearest sun-shadow actors (`40`), and limit combat SFX (`≤ 3 voices / 45 ms`).
