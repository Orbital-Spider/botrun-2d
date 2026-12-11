# Botrun 2D — Procedural Road, Biomes, `EPB` Progression & Horde Rules

Read this file when working on terrain/chunk streaming, procedural road generation, biomes, Crossroads, Seeded Director events, Enemy Potency Budget (`EPB`), NPC stats/abilities, corpse loot chests, or horde batching/throttling. Keep under `32 KB` / `500 lines` (`< 500 chars/line`).

> **Live vs Next-Up Status:** `150`-mob / `600`-projectile horde `SpriteBatch` engine & mobile governor (`ProjectileSystem`, adaptive `ActorSheetPool ≤ 6`, damaged-only `HpBarBatch`, nearest-`40` sun shadows + contact shadows, `≤ 24` merged texts, multi-sample `SfxPool` + `≤ 3 / 45ms` limiter), `0★–3★` Corpse Chests & Animal Loot Bags, gathering, and woodcutting are **live**.
> The live world loops 3 `640×3648` Meadow→Forest chunks; Slices 5–8 (`EPB` 4-stat/Parry QTE, 3-chunk road treadmill, 3D weapon cards/enchants, and multi-biome Skeletons/mining) queue next.

## Seamless Procedural Road, Biomes & Crossroads

- **3-chunk treadmill (zero sections):** Keep `3` flat shadow-receiving ground chunks (`3 × 640×2048` ref px, `~15 MB` total ground VRAM) rolling ahead of the Bot (`[Behind]`, `[Current]`, `[Ahead]`), painting `64×64` Wang/autotiles + continuous spline road + set-piece stamps across 4–6 frames.
  - Clamp southward bow-kiting above `[Behind]`'s south edge, recycle the Goblin Trader ahead when far south, show `Distance · Biome` in `#top-left`, and silently rebase world `Z` every `~20,000` units.
- **Biomes & dual-atlas cap:** Meadow → Forest → future **Desert** (amber dust haze, sand streaks), **Snow** (snowfall, cold mist carved by warm campfires), and **Undead** (low green/violet crypt mist + modular-armored Skeletons). Crossfade borders over `512–1024 px` and keep at most `2` Scenery Atlases (`Current` + `Incoming`) in VRAM.
- **AFK-safe Crossroads:** `640×1024` fork stamps present **Main**, **Easier/Safe**, **Harder/Elite**, or **Mystery/Sidequest** branches (`~6–8s` signpost approach) before curving back toward `x ≈ 320` on the next chunk. **Zero input automatically follows Main Road** so unattended semi-idle runs never stall.
- **Seeded Director & Weird Event Deck:** `(RunSeed, ChunkIndex, BranchId)` alternates combat tension waves, quiet recovery stretches with guaranteed Camp/Firewood pity floors, set-piece stamps, and a `~5–10%` shuffle-bag of weird events (Bandit-vs-Bear brawls, abandoned lit camps with food, coin-trail ambushes/shrines, sieged Goblin Trader, oddity NPCs) without back-to-back repeats.
- **World Gathering (Auto-Spawning Pop-ups + Single-Tap) & Woodcutting Minigame:**
  - **Sparse Auto-Spawning Pop-ups & Single-Tap Walk-to-Gather (no minigame):** Out of combat, the game automatically shows sparse category-varied gather pop-ups (`≤ 3` nearby) over curated spots; **tapping** one walks the Bot over to gather **Yellow / Dry Grass Tufts** (`Dry Grass`; green grass & flowers excluded), **Firewood Stacks** (`Firewood`, shrinks stack), or **Small Loose Stones (`32×32`)** (`Stone`; boulders stay left for future mining).
  - **Axe-Gated Straight-Slash Woodcutting & Future Ore Mining:** **Only when owning an Axe** (equipped or in Bag), nearby Trees spawn axe pop-ups; tapping walks the Bot to the trunk and opens **"Slash-the-Notch"** (`8 / 12 / 18` Chop Bars by tree size; grades stroke position & angle along **straight** angled cut lines: `+2` bars + chime SFX on Clean Cut, `+1` on Good, `0` on Miss → 3D topple → `Firewood` + `Wood Scraps`); future **Ore Veins** `[Slice 8]` open **"Peck-the-Vein"**.

## `EPB` PvE Progression, Shared 4-Stat NPCs & Enemy Weapon Specials

- **Controllable `EPB` curve:** Distance × branch multiplier sets encounter `EPB` across weighted profiles (*Solo Champion*, *Elite Duo/Trio*, *Patrol*, *Loot Squad*, *Swarm*, *Bullet-Hell*), scaling $\text{EPB} \approx \text{Count}^{0.75} \times (\text{BaseCost} + \text{Level} + \text{GearOrAffix})$ above a biome `Level` floor.
- **Shared expanded 4-stat engine (`stats.ts`):** Every NPC and animal runs on the exact same parent/child stat system as the Bot — including all 8 expanded children (`Level`: `CCchance`; `PWR`: `PierceCount`, `CCduration`, `EfctChance`, `CCbreak`; `SPD`: `CastSpeed`; `ENR`: `EfctDuration`, `AbilityRegen`, plus subtle `LCK` proc nudges).
  - Includes a shared runtime **CC & Status Effect hook** (stun, slow/frost, burn/bleed/poison DoT) and multi-roll defense: `Accuracy → Crit → Dodge (0 dmg) → Parry (0-dmg weapon deflect; pops ~1s COUNTER! instant-crit QTE on Bot, ~3s horde CD) → Block (reduced dmg, nerfed SPD reflex scaling; main Block from Shields/Abilities)`.
- **Lucky Treasure Mobs:** `LCK` stays in the NPC SP pool. High-`LCK` rolls boost enemy Crit/Dodge and virtual Shop star luck, attach a golden shimmer + spawn chime, and multiply death loot (`DropRateMult` & `RareFindMult`).
- **Humanoid virtual Shop vs beast mutations:**
  - *Humanoids (Bandits, Skeletons):* Spend `Gear EPB` as virtual gold in the Shop roller (weapon priority → armor → 3-of-a-kind star combines up to `3★`), splitting Gear budget across `Count > 1` squads.
  - *Animals / Monsters:* Spend `Gear EPB` on `0★–3★` natural **Mutations/Affixes** (*Alpha* `+HP/size`, *Rabid* `+SPD/atkSpeed`, *Hardened* `+Block`, *Venomous/Spitter* ranged projectiles).
- **NPC Weapon Abilities (`~0.6s` telegraph + horde cap):**
  - Armed NPCs can cast their equipped weapon's Special Ability (`Crushing Blow`, `Flurry Stab`, `Whirlwind Cleave`, Bow `Piercing Shot`) at **`~1.75×–2.5×` higher EP cost**, naturally gating specials behind `ENR` and `+EP` gear.
  - Every enemy special plays a **`~0.6s` visible wind-up telegraph** (red ground danger zone/line + enemy cast bar + charge cue) so the player can dodge or react.
  - **Horde Cast Cap:** At most `2–3` simultaneous enemy special wind-ups on screen (prioritizing Leaders/Elites).

## `0★–3★` Corpse Chests, Animal Loot Bags & Pickup Rules

- **Armed enemies drop Chests; animals drop Loot Bags (with golden aura & SFX):**
  - *Armed humanoids/skeletons* bundle their rolled gold, surviving gear, and scraps into a **`0★–3★` Chest** (`0★ Wooden` → `1★ Ironbound` → `2★ Red & Gold` → `3★ Prismatic`) tiered by total worn equipment gold value.
  - *Animals & crafting wildlife* drop a **`0★–3★` Loot Bag** (`Forager` → `Hunter` → `Prime` → `Alpha`, `LOOT` tag in Inventory) holding **that exact killed creature's materials/food** — e.g., killing a Chicken always yields a Loot Bag containing `10–20 Feathers` (plus rolled `Egg` / `Raw Chicken`), never empty or unrelated loot.
  - Dropped Chests and Loot Bags batch in 1 draw call (`ContainerBatch`), **consolidate nearby same-category ground drops** into multi-parcel piles (`0★→3★` tier upgrade, zero lost loot), and cap visible **golden-yellow bubble auras** (`LootAuraBatch`) to the **nearest `10` containers** with crowd dimming so mobile fillrate stays fast.
- **Pickup (`50%` Bot auto-grab + `Swipe / Tap` switch `[Experiment]`):**
  - Left unattended, **the Bot randomly collects `50%` of chests and loot bags** it passes so idle runs still earn steady supplies while active play earns `100%`.
  - Active player pickup supports **Swiping** and/or **Tapping** (`MENU` toggle to test `Swipe`, `Tap`, or `Both` `[Experiment]`). Dragging (`≥ 12 px`) or touching a container enters Loot Pickup without steering the Bot or canceling Bow draw; clean stationary taps still steer or lock targets.
- **Open inside Inventory (Bag):** Collected Chests and Loot Bags go **closed into the Bag** (stacking cleanly by container type & `0★–3★` tier while queuing each killed mob's exact rolled drops) and are **opened by the player inside Inventory**.

## Mobile Horde & Bullet-Hell Ceiling (`[Experiment]`)

- **Target cap:** Up to **`150` on-screen mobs + `500–600` pooled projectiles** on `360×675` portrait phones at smooth FPS without losing visible modular equipment.
- **Adaptive humanoid dressing (`ActorSheetPool ≤ 6`):** Low counts (`≤ 6` on screen) dress every Bandit/Skeleton in a unique random outfit; mid/late-game hordes share `4` pooled squad-template `ActorSheet`s batched per template while reserving `2` unique `ActorSheet` slots for Bosses, Leaders, and Treasure Mobs.
- **Batching & Horde Governor:** `SpriteBatch` shared mobs, ground containers (`≤ 10` visible bubble auras + proximity parcel merge), **damaged-only** HP bars, and a `600`-slot zero-GC `ProjectileSystem`; cap `192×64` floating texts (`≤ 24` with `0.15–0.28s` merge + static `"DODGE"`/`"MISS"` cache), full 3D level-up cylinders with `4.5s` fast-level single-quad fallback, scale crowd particles, cap nearest sun-shadow actors (`40`), and limit combat SFX (`≤ 3 voices / 45 ms`).
