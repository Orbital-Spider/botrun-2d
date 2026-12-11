# Botrun 2D — Great Plan (Sliced Execution Checklist)

Read this file whenever the owner asks to **"do the great plan"**, **"start/continue the great plan"**, or **"do the next slice"**. Keep under `32 KB` / `500 lines` (`< 500 chars/line`).

## Agent Slice-by-Slice Protocol (READ FIRST)

1. **Execute ONE slice at a time:** Find the **first unchecked (`[ ]`) Slice** below and implement **only that single slice** (unless the owner explicitly names multiple slices).
2. **Read owning docs first:** Read [ARCHITECTURE.md](../ARCHITECTURE.md) plus any `docs/*.md` relevant to the slice (`WORLD_AND_PVE.md`, `ITEMS_AND_CREATURES.md`, `PIXELLAB_PROMPTING.md`).
3. **Obey all 8 Continuity Guardrails** in the section below so earlier slices never break or require rewrites in later slices.
4. **Verify & update before stopping:**
   - Run `npm run build` (`tsc && vite build` + `/library/` postbuild) and fix any errors.
   - Mark the completed slice **`[x]`** in this file, sync `Current work` in [BOTRUN_DESIGN.md](../BOTRUN_DESIGN.md) (and [ARCHITECTURE.md](../ARCHITECTURE.md) if new modules landed), and verify touched docs stay `< 32 KB` / `< 500 lines` / `< 500 chars/line`.
   - **STOP and report what to playtest** so the owner can evaluate the slice before approving the next one.

---

## Cross-Slice Continuity Guardrails (Mandatory)

1. **`ActorSheet` Weapon Icon Fallback (Slice 1 → `actor-sheet.ts`):** `ActorSheet.compose()` loads `weaponItem.icon` via `new Image()` with no fallback. Every new `0★–3★` melee weapon tier must reuse a valid PNG or render a cached `32×32` canvas data-URL fallback in `actor-sheet.ts` so upgraded weapons never turn invisible in the Bot's hands.
2. **Unified Canvas Pointer Router (Slice 2 ↔ Slice 3 → `main.ts`):** Live `main.ts` triggers ground-steer and cancels Bow draw on `pointerdown`. Build **one unified router** in Slice 2 (`short tap on pointerup < 16 px` = target-lock or ground-steer with auto-Camp Rest on arrival; `drag ≥ 16 px` = Slice 3 Loot Swipe preserving Bow draw; single-tap floating `.gather-pop` badges = walk-to-gather / Woodcutting) so Tap, Swipe, Bow Aim, and Gathering never conflict.
3. **Chunk-Local Harvest Node IDs (Slice 2 → Slice 6 → `world.ts`):** Key harvestable trees, rocks, grass, and firewood stacks by `(chunkId, localNodeIdx)` — never by global array index or raw world `Z` — so Slice 6's rolling 3-chunk recycling and `Z` rebasing need zero Slice 2 rewrite.
4. **External FIFO Container Queues & Auto-Sell Guard (Slice 1 ↔ Slice 3 → `bag.ts`):** Any `BagSlot` with `meta` stops stacking in `bag.ts`! Store `0★–3★` Chest & Material Pack drop queues in a typed map *outside* `BagSlot.meta` (`≤ 8` total stacked slots), and **exclude unopened Chests/Material Packs from `Mark for Sale` Auto-Sell**.
5. **Preserve Loose `ItemDrop` for Overflow & Manual Drops (Slice 3 → `spawner.ts`):** Route *enemy death loot* into `0★–3★` Chests & Material Packs, **but keep `spawner.ts`'s loose `ItemDrop` path intact** for `200/200` full-bag overflow spills and drag-to-drop onto the meadow. Add `Stone` & `Bronze` test stock to `Dev → Load 3★ Test Gear`.
6. **Per-Quad UV `SpriteBatch` for Pooled Humanoid Squads (Slice 4 → `spawner.ts`):** Each pooled `ActorSheet` holds all `27×8` frames. Draw squads sharing a pooled `ActorSheet` via per-quad UV `SpriteBatch` (not shared-UV `InstancedMesh`) so `30` skeletons on `1` sheet animate, face, and hit-flash independently in `1` draw call.
7. **Parry vs. Block Identity & Uniform `0★–3★` Weapons (Slice 1 & Slice 5):** Defense rolls run `Dodge (0 dmg, no QTE) → Parry (0-dmg weapon deflect + ~1.0s COUNTER! instant-crit QTE, ~3s horde CD) → Block (% dmg reduction, no QTE)`. Every base weapon line (`Club`, `Dagger`, `Hammer`, `Mace`, `Axe`, `Sword`, `Trident`, `Bow`) runs `0★ → 1★ → 2★ → 3★`.
8. **Stretch-Removal Invariants (Slice 1 & Slice 6):** `Divine Rescue` has **no per-stretch cap** and **no enemy-count gate** (unlocked in Slice 1: castable anytime `Grace ≥ 1`, even with `0` mobs around). In Slice 6: show `Distance · Biome` in `#top-left`, clamp southward bow-kiting above `[Behind]`'s south margin, and recycle the singleton Goblin Trader + Mule ahead when `> 1.5` chunks south.

---

## Live Slice Progress

- [x] **Slice 1** — HUD, `0★–3★` Melee Weapon Combines, Gold Shots, Unlimited Divine Rescue, Trader Flask & Auto-Sell
- [x] **Slice 2** — Unified Touch Router, Auto-Spawning Single-Tap World Gathering & Tree Woodcutting Minigame
- [x] **Slice 3** — `0★–3★` Corpse Chests, Animal Loot Bags & `Wood/Stone/Metal/Bronze` Masterwork Arrows
- [ ] **Slice 4** — `150`-Mob / `600`-Projectile Horde `SpriteBatch` Engine & Mobile Governor `[Experiment]`
- [ ] **Slice 5** — Expanded `4-Stat` + CC/Status + Parry `COUNTER!` QTE Engine, `EPB` Mobs & Telegraphed NPC Specials
- [ ] **Slice 6** — Seamless 3-Chunk Procedural Road Treadmill, Seeded Director, Weird Deck & AFK-Safe Crossroads
- [ ] **Slice 7** — Dual-Atlas Multi-Biome Streamer (Desert, Snow, Undead), Modular Skeletons & Peck-the-Vein Ore Mining

---

## Detailed Slice Specifications

### [x] Slice 1 — HUD, `0★–3★` Melee Combines, Gold Shots, Divine Rescue, Trader Flask & Auto-Sell
- **Files:** `game/index.html`, `game/experiment/{hud,inventory,actor-sheet,state,combat,spawner}.ts`, `game/experiment/data/{items,loot,strings}.ts`
- **Deliverables:**
  1. **Inventory on top of `#top-left`:** Remove `main.inv-open #top-left { z-index: 21 }` in `index.html` so open Inventory / Camp Equipment UI (`z-index: 20`) renders above top-left distance, FPS, and buffs (`z-index: 6`).
  2. **Hide Food & Drink HUD Outside Camp + Center Gold:** Hide `#btn-food` & `#btn-drink` completely when outside Camp (visible & usable at Camp only); lock `#gold.res-pill` min-width (`~86 px`) so neighbor buttons never shift, and center the Gold count text inside `#gold`.
  3. **One Cast/Name Bar Per Ability (`W1` & `W2`):** Convert the two stacked bars under `[W1] [W2]` so **Top Bar** = `W1` cast/cooldown/EP fill + `W1` ability name, and **Bottom Bar** = `W2` cast/cooldown/EP fill + `W2` ability name (dimmed/blank when `W2` has no skill).
  4. **`~3×` Brighter Soft Consumable Gradients:** Keep neutral `#5e5344` borders while brightening interior slot gradients by item type: **Emerald Green** (Cooked HP Food), **Warm Amber-Red** (Raw Uncooked Food), **Mana Sky-Blue** (EP Drinks), **Arcane Purple** (`10m` Buffs).
  5. **Full `0★ → 3★` Melee Weapon Combines & Multi-Set Highlighting:** Give all 6 1H melee lines (`Club`, `Shank/Dagger`, `Hammer`, `Mace`, `Hatchet/Axe`, `Shortsword`) plus the 2H `Trident` polearm line full `0★ → 1★ → 2★ → 3★` upgrade chains, wire `ActorSheet` canvas-icon fallback *(Guardrail #1)*, and update `findCombinableGroups` to highlight **every** full `3×` group (`3, 6, 9…`) in the Bag.
  6. **Affordable Gold Shots:** Change `goldShotCost` from `1 + Level` to **`1 + floor((Level - 1) / 5)` G/hit** (`1G` at `Lv. 1–5`, `2G` at `Lv. 6–10`, `3G` at `Lv. 11–15`, …).
  7. **Unlimited `Grace`-Gated Divine Rescue:** Remove `rescueUsedStretch === state.stretch` (`"USED"` lockout) and remove the `onScreen.length === 0` block — castable as many times as the player has `Grace` (`1 Grace`/cast), even with `0` enemies on screen.
  8. **Goblin Trader Golden Potion Upgrades:** Replace the `15%` wallet tax with a steep flat Gold sip cost + flat HP/EP restore, and add **separate Goblin Trader Flask Upgrades** (**Restore Amount** upgrades & **Use-Cost** reductions) with a high minimum sip-cost floor and escalating upgrade prices so it remains an expensive emergency heal.
  9. **Batch `🪙 Mark Sell` + Goblin Auto-Sell `[Experiment]`:** Add a Bag `Mark Sell` toggle to tap/drag-tag multiple items while running (protecting un-unlocked HUD Relics, Grace, and unopened Chests/Packs); entering `TRADER_INTERACT_DIST` auto-sells marked items with coin VFX + summary toast (isolated for easy revert).
- **Eval checklist for owner:** Check Inventory overlapping `#top-left`, Camp-only Food/Drink visibility + centered Gold, dual `W1`/`W2` bars, brighter consumable gradients, combining 3×/6× melee weapons (`0★→3★`) visible in hands, `1G` Gold Shots, multi-cast Divine Rescue, Trader Flask upgrades, and Auto-Sell on meeting Trader.

---

### [x] Slice 2 — Unified Touch Router, Auto-Spawning Single-Tap Gathering & Tree Woodcutting Minigame
- **Files:** `game/experiment/{main,world,camp,hud,woodcutting}.ts`, `game/experiment/data/{loot,strings}.ts`
- **Deliverables:**
  1. **Unified Canvas Gesture Router & Auto-Rest on Camp Arrival:** Implement Guardrail #2 (`short tap < 16 px` on `pointerup` = enemy target-lock or ground-steer; `drag ≥ 16 px` = Loot Swipe hook without canceling Bow draw). Driving/steering the Bot into any camp (lit or unlit) automatically turns on **Rest at Camp** without force-opening `Light Fire`.
  2. **Sparse Auto-Spawning Pop-ups + Single-Tap Walk-to-Gather (No Minigame):** Using chunk-local `(chunkId, localNodeIdx)` IDs *(Guardrail #3)*, the game automatically displays sparse category-varied floating gather & woodcutting pop-ups (`≤ 3` nearby out of combat); simply **tapping** a pop-up walks the Bot over to harvest:
     - **Yellow / Dry Grass Tufts only** → `Dry Grass` kindling (green grass tufts & wildflowers excluded).
     - **Camp / Roadside Firewood Stacks** → `1–3 Firewood` (visibly depletes stack).
     - **Small Loose Stones (`32×32` small stone clusters only)** → `Stone` (feeds `1★` Stone-Tipped Arrows; `48px`/`64px` boulders & outcrops are non-gatherable and reserved for Slice 7 Ore Mining).
  3. **Axe-Gated Tree Woodcutting Minigame ("Slash-the-Notch") (`woodcutting.ts`):** Available **only when owning an Axe** (equipped or in Bag); tapping a Tree's axe pop-up walks the Bot to the trunk and opens the `70%` black bark-notch popup (`8 / 12 / 18` Chop Bars by tree size; grades stroke position & angle along **straight** angled cut lines: `+2` bars + chime SFX on Clean Cut, `+1` on Good, `0` on Miss; Axe bonus yield) → 3D topple + `34×34` loot chips.
- **Eval checklist for owner:** Test driving Bot to camp (auto-Rest), tapping Grass / Firewood / Rock / Tree pop-ups so the Bot walks over, and swiping the glowing bark notch to chop down Trees.

---

### [x] Slice 3 — `0★–3★` Corpse Chests, Animal Loot Bags & Masterwork Arrows
- **Files:** `game/experiment/data/{loot,items,creatures,strings}.ts`, `game/experiment/{bag,spawner,inventory,crafting,main,hud,vfx,audio}.ts`
- **Deliverables:**
  1. **Corpse Chests vs. Animal Loot Bags (+ Golden Bubble Aura & SFX):** Armed enemies drop **`0★–3★` Chests** (`0★ Wooden`, `1★ Ironbound`, `2★ Red & Gold`, `3★ Prismatic` by worn gear value); animals drop **`0★–3★` Loot Bags** (`LOOT` tag in Bag) holding guaranteed creature drops (Chicken → `10–20 Feathers` + rolled `Egg`/`Raw Chicken`), with a golden bubble aura + chime SFX & starburst VFX. Loose `ItemDrop` stays for overflow & manual drops *(Guardrail #5)*.
  2. **External FIFO Bag Stacking + Pickup Switch `[Experiment]`:** Store drop-parcel queues outside `BagSlot.meta` *(Guardrail #4)* so containers stack into `≤ 8` Bag slots and **open inside Inventory**. Left alone, the Bot randomly auto-collects **`50%`** of passed containers; active players collect `100%` via a `MENU` **`Loot Pickup: Both / Swipe / Tap`** switch.
  3. **Arrows (`Wood / Stone / Metal / Bronze`), Handle Scraps & Masterwork *(shipped early with Slice 2 evaluation)*:** Arrow tips & workbench inputs run `0★` Wood (`Wood Scraps` + broken wooden weapon hafts) → `1★` Stone (`Stone`) → `2★` Metal (`Metal Scraps`) → `3★` Bronze (`Bronze` rare drop; `Stone` & `Bronze` in `Dev` test gear); `0 Miss` grants bonus extra arrows and **All Perfect** crafts same-star **Masterwork** arrows (`ammo-arrow-mw-0..3`).
- **Eval checklist for owner:** Kill Chickens/Wolves vs Bandits, test `50%` idle Bot pickup vs `Both/Swipe/Tap` pickup, open stacked Chests & Material Packs in Inventory, and craft bonus + Masterwork `0★–3★` arrows at Camp.

---

### [ ] Slice 4 — `150`-Mob / `600`-Projectile Horde `SpriteBatch` Engine & Governor `[Experiment]`
- **Files:** `game/experiment/{projectile,spawner,actor-sheet,vfx,audio,world,combat,hud}.ts`
- **Deliverables:**
  1. **Pooled `ProjectileSystem` (`projectile.ts`):** Zero-GC `600`-slot SoA projectile pool rendered in `1` `SpriteBatch` draw call with `BUCKET_Z` / 2D spatial cell collision (shared by player arrows, enemy bows, spitters, and spells).
  2. **Batched Mobs, Adaptive `ActorSheetPool` & Damaged-Only HP Bars:** `SharedMobBatch` per active creature sheet; per-quad UV `HumanoidSquadBatch` *(Guardrail #6)* using adaptive `ActorSheetPool ≤ 6` (unique random outfits when `≤ 6` visible → `4` squad templates + `2` unique Leader/Treasure slots in hordes); `1`-draw-call `HpBarBatch` (hidden on undamaged grunts).
  3. **Horde Governor, Multi-Variant SFX Router + `Dev` Stress Test:** Floating damage text cap (`≤ 24` with `0.15s` per-target multi-hit merge), crowd-scaled hit particles, nearest-`40` crisp sun-shadow actor casters (+ batched contact shadows for overflow fodder), round-robin multi-sample `SfxPool` + combat SFX voice limiter (`≤ 3 voices / 45 ms`) with remade/varied hit & swing samples, and a `Dev` Menu **Horde Stress Test** (`60 / 150 Mobs + Bullet Wave`).
- **Eval checklist for owner:** Run `Dev` Horde Stress Test on PC & phone (`npm run phone`) to verify FPS, modular equipment visibility, independent animations, audio clarity, and screen readability at `150` mobs + `600` projectiles.

---

### [ ] Slice 5 — Expanded `4-Stat` + CC/Status + Parry QTE, `EPB` Mobs & Telegraphed NPC Specials
- **Files:** `game/experiment/data/{progression,creatures,items,strings}.ts`, `game/experiment/{stats,state,combat,spawner,vfx,hud}.ts`
- **Deliverables:**
  1. **Expanded `4-Stat` Children + CC/Status Runtime + Parry QTE:** Add `CCchance` (`Level`), `PierceCount` / `CCduration` / `EfctChance` / `CCbreak` (`PWR`), `CastSpeed` + nerfed reflex `BlockChance` (`SPD`), `EfctDuration` / `AbilityRegen` (`ENR`), subtle `LCK` proc nudges, and separate `ParryChance`.
     - Wire runtime `stun`, `slow/frost`, and `bleed/burn/venom DoT`, update `#stats-sheet`, and add the **`0`-dmg Parry → `~1.0s` `⚔ COUNTER!` `100%`-Crit QTE** above `#hud-lower` (`~3s` horde CD, zero AFK penalty; *Guardrail #7*) with **bespoke satisfying steel-ring Parry deflect + lethal `COUNTER!` riposte SFX** (plus CC/status & NPC `0.6s` wind-up telegraph SFX via PixelLab `create_sound_effect`).
  2. **Unified `EPB` Spawner, Mutations & Lucky Treasure Mobs:** Put every NPC & animal on `computeActorStats()` and scale encounters via $\text{EPB} = \text{Count}^{0.75} \times (\text{BaseCost} + \text{Level} + \text{GearOrAffix})$ + Encounter Profile weights (*Duelist*, *Elite Pack*, *Loot Squad*, *Swarm*, *Bullet-Hell*).
     - Includes Humanoid Virtual Shopper (weapon priority, star combines, shared squad kits), `0★–3★` **Beast Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous/Spitter*), shimmering **Lucky Treasure Mobs** on high-`LCK` rolls, and consolidated pack drops.
  3. **Telegraphed Higher-EP NPC Weapon Specials:** Armed NPCs with sufficient `MaxEP` cast their weapon's Special Ability (`1.75×–2.5×` EP cost) with a **`~0.6s` red ground telegraph + cast bar** (scaled by `CastSpeed`) and a **`≤ 2–3` concurrent horde cast cap**.
- **Eval checklist for owner:** Feel early-to-late `EPB` progression, test Parry `COUNTER!` crits, dodge `0.6s`-telegraphed NPC weapon specials, hunt a Lucky Treasure Mob, and inspect expanded stats in `#stats-sheet`.

---

### [ ] Slice 6 — Seamless 3-Chunk Treadmill, Seeded Director, Weird Deck & Crossroads
- **Files:** `game/experiment/{rng,director,ground,world,spawner,combat,hud,main}.ts`, `game/experiment/data/prefabs.ts`
- **Deliverables:**
  1. **Seamless 3-Chunk Ring Buffer & Tile/Spline Painter:** Rolling `3 × 640×2048` flat shadow-receiving ground chunks, time-sliced `64×64` Wang/autotiles + continuous `C1` spline road + prefab ground masks across 4–6 frames, stale south bucket cleanup, south bow-kite clamp, Goblin Trader ahead-recycling, `#top-left` `Distance · Biome` label *(Guardrail #8)*, silent `Z` coordinate rebase every `~20,000` units, and preserved `?editor` single-chunk mode.
  2. **Seeded Director & Weird Event Deck:** Deterministic `(RunSeed, ChunkIndex, BranchId)` PRNG (shown in `Dev` menu), *Tension → Release → Curiosity* pacing with guaranteed Camp/Firewood pity floor, modular `640×H` road stamps, and the **Shuffle-Bag Weird Event Deck** (Bandit-vs-Bear brawls, warm abandoned camps with food, coin-trail ambushes, sieged Trader, eccentric solo elites).
  3. **AFK-Safe Crossroads:** `640×1024` Y-fork / 3-way signpost stamps (`~6–8s` non-pausing approach badges; **zero input auto-follows Main Road**; tapping Easier/Safe, Harder/Elite, or Mystery/Sidequest applies branch modifiers and splines smoothly back to `x ≈ 320`).
- **Eval checklist for owner:** Run seamlessly across `25+` chunks (`Z`-rebase & zero stutter), test active vs AFK Crossroad choices, and encounter Weird Deck events.

---

### [ ] Slice 7 — Multi-Biome Streaming (Desert, Snow, Undead), Skeletons & Ore Mining
- **Files:** `game/experiment/{world,weather,mining}.ts`, `game/experiment/data/{creatures,items,loot}.ts`
- **Deliverables:**
  1. **Dual-Atlas Biome Streamer & Weather Modes:** Cap resident biome `SceneryAtlas` textures at `≤ 2` (`Current` + `Incoming`), crossfade `512–1024 px` biome borders, and add Desert (amber heat-dust, sand streaks), Snow (snowflakes, cold mist carved by campfires), and Undead (green/violet crypt fog) presets.
  2. **Modular Skeletons, Armor Grades & Peck-the-Vein Ore Mining (`mining.ts`):** Wire modular-armored **Skeletons** onto the `96×96` human rig & adaptive squad batcher, add **Leather** & **Metal** armor tiers, and add **Ore-Bearing Rock Veins** with the **"Peck-the-Vein"** tapping minigame (pecking sparkling ore cracks for Iron, Bronze, and rare ores — distinct from Woodcutting's swipe; art generated per [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md) as PixelLab quota renews `2027-01-03`).
- **Eval checklist for owner:** Travel across biome transitions, fight late-game dressed Skeleton hordes, and mine Ore Veins.
