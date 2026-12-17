# Botrun 2D — Great Plan (Sliced Execution Checklist)

Read this file whenever the owner asks to **"do the great plan"**, **"start/continue the great plan"**, or **"do the next slice"**. Keep under `32 KB` / `500 lines` (`< 500 chars/line`). Completed slice details live in [BUILD_LOG.md](BUILD_LOG.md).

## Agent Slice-by-Slice Protocol (READ FIRST)

1. **Execute ONE slice at a time:** Find the **first unchecked (`[ ]`) Slice** below and implement **only that single slice** (unless the owner explicitly names multiple slices).
2. **Read owning docs first:** Read [ARCHITECTURE.md](../ARCHITECTURE.md) plus any `docs/*.md` relevant to the slice (`COMBAT_AND_STATS.md`, `CAMP_AND_CRAFTING.md`, `UI_AND_HUD.md`, `WORLD_AND_PVE.md`, `BIOMES_AND_BOSSES.md`, `ITEMS_AND_CREATURES.md`, `PIXELLAB_PROMPTING.md`).
3. **Obey all 9 Continuity Guardrails** below so earlier slices never break or require rewrites in later slices.
4. **Verify & update before stopping:**
   - Run `npm run build` (`tsc && vite build` + `/library/` postbuild) and fix any errors.
   - Mark the completed slice **`[x]`** below, rotate finished details to [BUILD_LOG.md](BUILD_LOG.md), sync `Current Work` in [BOTRUN_DESIGN.md](../BOTRUN_DESIGN.md) (and [ARCHITECTURE.md](../ARCHITECTURE.md) if new modules landed), and confirm touched docs stay comfortably within chunk limits.
   - **STOP and report what to playtest** so the owner can evaluate the slice before approving the next one.

---

## Cross-Slice Continuity Guardrails (Mandatory)

1. **`ActorSheet` Weapon Fallback → 3D Floating Weapon Cards (Slice 1 & Slice 7 → `actor-sheet.ts`):**
   - `ActorSheet.compose()` loads `weaponItem.icon` with a cached `32×32` canvas data-URL fallback so `0★–3★` weapons never turn invisible.
   - When Slice 7 moves `W1`/`W2` onto independent **3D Floating Weapon Cards**, keep that fallback texture path intact for every weapon tier and leave `ActorSheet` compositing body + worn armor cleanly.
2. **Unified Canvas Pointer Router (Slice 2 ↔ Slice 3 → `main.ts`):**
   - One unified router owns canvas touch/pointer input: short tap (`< 16px` on `pointerup`) = container pickup (`Both/Tap`), else target-lock or ground-steer; drag (`≥ 12px`) = Loot Swipe (`Both/Swipe`, preserving Bow draw); single-tap `.gather-pop` badges = walk-to-gather / Woodcutting.
3. **Chunk-Local Harvest Node IDs (Slice 2 → Slice 6 → `world.ts`):**
   - Key harvestable trees, rocks, grass, and firewood stacks by `(chunkId, localNodeIdx)` — never global array index or raw world `Z` — so rolling 3-chunk recycling and `Z`-rebasing stay intact.
4. **External FIFO Container Queues & Auto-Sell Guard (Slice 1 ↔ Slice 3 → `bag.ts`):**
   - Any `BagSlot` with `meta` stops stacking in `bag.ts`. Keep `0★–3★` Chest & Loot Bag parcel queues in a typed map *outside* `BagSlot.meta` (`≤ 8` stacked slots), and exclude unopened Chests/Loot Bags from `Mark Sell` Auto-Sell.
5. **Preserve Loose `ItemDrop` for Overflow & Manual Drops (Slice 3 → `spawner.ts`):**
   - Route enemy death loot into `0★–3★` Chests & Loot Bags, but keep `spawner.ts`'s loose `ItemDrop` path intact for `200/200` full-bag overflow spills and drag-to-drop onto the meadow.
6. **Per-Quad UV `SpriteBatch` for Pooled Humanoid Squads (Slice 4 → `spawner.ts`):**
   - Each pooled `ActorSheet` holds all `27×8` frames. Draw squads sharing a pooled `ActorSheet` via per-quad UV `SpriteBatch` (not shared-UV `InstancedMesh`) so `30` skeletons on `1` sheet animate, face, and hit-flash independently in `1` draw call.
7. **Parry vs. Block Identity & Uniform `0★–3★` Weapons (Slice 1 & Slice 5):**
   - Defense rolls run `Dodge (0 dmg, no QTE) → Parry (0-dmg weapon deflect + 1.05s COUNTER! instant-crit QTE, 6.5s horde CD) → Block (% dmg reduction, no QTE)`.
   - Every base weapon line (`Club`, `Dagger`, `Hammer`, `Mace`, `Axe`, `Sword`, `Trident`, `Bow`) runs `0★ → 1★ → 2★ → 3★`.
8. **Stretch-Removal Invariants (Slice 1 & Slice 6):**
   - `Divine Rescue` has **no per-stretch cap** and **no enemy-count gate** (castable anytime `Grace ≥ 1`, even with `0` mobs around).
   - Keep `Distance · Biome` in `#top-left`, clamp southward bow-kiting above `[Behind]`'s south margin, and recycle the singleton Goblin Trader + Mule ahead when `> 1.5` chunks south.
9. **Mandatory `3`-Candidate Sprite Gate & `8`-Dir Skeletons (All Slices):**
   - For **any** new sprite (icons, `Chaos Gem`, ores/veins, weapons, biome props, Skeletons, or Leather/Metal armor), **always show `3` static/standing candidates first and pause for the owner to pick `1` before animating or putting it in the game**.
   - Stay **8-direction**; show all 8 angles on `3` `6`-gen `make_item` candidates before `dress_animation`, and use bare-fist `Lead Jab` (never `High Kick`) on Skeletons.

---

## Live Slice Progress

- [x] **Slice 1** — HUD overhaul, `0★–3★` melee weapon combines, Gold Shots, unlimited Divine Rescue, Trader `FLASK` upgrades & `Mark Sell` Auto-Sell *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 2** — Unified touch router, auto-spawning single-tap world gathering & axe-gated tree woodcutting minigame *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 3** — `0★–3★` Corpse Chests, Animal Loot Bags, FIFO container queues & `Wood/Stone/Metal/Bronze` Masterwork arrows *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 4** — `150`-Mob / `600`-Projectile Horde `SpriteBatch` engine, adaptive `ActorSheetPool ≤ 6` & mobile governor `[Experiment]` *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 4.5** — Camp button layout, `3.0s` channeled `Food Regen` & `3★` `Well Fed`, unarmed/beast multi-variant SFX, `2×` chop lines & V3 Pro craft/arrow/scrap sprites *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 5** — Expanded `4-Stat` + CC/Status + Parry `COUNTER!` QTE, `EPB` spawner, Mutations, Mu Golden Mobs & `0.6s` telegraphed NPC specials *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 6** — Seamless `2×`-wide 3-chunk procedural road treadmill, per-Bot Director, Weird Deck, AFK-safe Crossroads (`15s` reveal → `27.5s` music) + `2026-12-12` polish *(archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [x] **Slice 7** — 3D Floating Weapon Cards (`W1`/`W2` Paper-Doll Arcs, 9-frame Bows + Nocked Arrows, Blade Trails) & `+1..+3` Chaos Gem Equipment Enchanting + `2×` Overall Lantern Radius *(awaiting owner playtest; archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [ ] **Slice 8** — Dual-Atlas Multi-Biome Streamer (Desert, Snow, Undead), `8`-Dir Modular Skeletons (`Lead Jab`), `0★–3★` Leather/Metal Armor & Peck-the-Vein Ore Mining

---

## Upcoming Slice Specifications

### [ ] Slice 8 — Multi-Biome Streaming (Desert, Snow, Undead), `8`-Dir Skeletons, Leather/Metal Armor & Ore Mining
- **Files:** `game/experiment/{world,weather,mining,actor-sheet,spawner}.ts`, `game/experiment/data/{creatures,items,loot}.ts`
- **Deliverables:**
  1. **Dual-Atlas Biome Streamer & Weather Modes:**
     - Cap resident biome `SceneryAtlas` textures at `≤ 2` (`Current` + `Incoming`) and crossfade `512–1024px` biome borders.
     - Add Desert (amber heat-dust, sand streaks), Snow (snowflakes, cold mist carved by campfires), and Undead (green/violet crypt fog) presets.
  2. **`8`-Dir Rig-Shared Modular Skeletons (Bare-Fist `Lead Jab`, Never `High Kick`):**
     - Owner-picked standing `8`-dir Skeleton state **`Skeleton Crypt B` (`415ecdec-0223-476a-b018-22f9ab889dbf` on `e4c8a309`, unpicked `A` deleted; shelved in `art-drafts/shelved-bosses-and-undead/`)** is locked — run the pose-locked `Running` (`8` gens) Cloth-layer alignment check on `415ecdec` when starting Slice 8.
     - Complete `Running`, `Cross Punch`, **`Lead Jab` (used by unarmed Skeletons even when armored — never `High Kick`)**, and `Falling Back Death`, dressing `Lead Jab` across `Cloth`, `Leather`, and `Metal` so armored unarmed Skeletons jab cleanly.
     - Fallback to `3–4` fixed pre-dressed Skeleton sheets (`~140` gens) only if rig-sharing fails badly.
  3. **Confirmed `0★–3★` Leather & Metal Armor (`3`-Candidate Gate) + Ore Mining (`mining.ts`):**
     - Generate `0★→3★` **Leather** & **Metal** ladders ([ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)) on `8`-dir `e4c8a309`, **showing `3` `6`-gen standing candidates (all 8 angles) per piece for owner pick before animating or wiring in game** *(Guardrail #9)*.
     - Add `3`-candidate **Ore Veins** with **"Peck-the-Vein"** mining (`mining.ts`) for Iron, Bronze, and rare ores.
- **Eval checklist for owner:** Pick from `3` candidates on all new Skeleton/Leather/Metal/Ore sprites before animation/integration, fight dressed Skeleton hordes (including armored bare-fist jabs), cross Desert/Snow/Undead biomes, and mine Ore Veins.

---

### Queued Content & Quick Tweaks *(See [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md) & [CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md))*
- ~~**`2×` Overall Lantern Radius:**~~ Done alongside Slice 7 (`276/316/356/392 px` in `state.ts`, min-clamp `216 px` in `fire.ts`).
- **Boss Encounters & Forest Biomes (`Sakura`, SFW `Blood`, `Undead` + Grave Robbing):** Follow the 2-stage Boss gate (`3` concepts → `3` static sprite candidates) and modular static mini-location rules in [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md).
