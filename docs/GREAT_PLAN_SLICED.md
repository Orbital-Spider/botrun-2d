# Botrun 2D — Great Plan (Sliced Execution Checklist)

Read this file whenever the owner asks to **"do the great plan"**, **"start/continue the great plan"**, or **"do the next slice"**. Keep under `32 KB` / `500 lines` (`< 500 chars/line`). Completed slice details live in [BUILD_LOG.md](BUILD_LOG.md).

## Agent Slice-by-Slice Protocol (READ FIRST)

1. **Execute ONE slice at a time:** Find the **first unchecked (`[ ]`) Slice** below and implement **only that single slice** (unless the owner explicitly names multiple slices).
2. **Read owning docs first:** Read [ARCHITECTURE.md](../ARCHITECTURE.md) plus any `docs/*.md` relevant to the slice (`COMBAT_AND_STATS.md`, `CAMP_AND_CRAFTING.md`, `UI_AND_HUD.md`, `WORLD_AND_PVE.md`, `BIOMES_AND_BOSSES.md`, `LORE_STORY_AND_SECRETS.md`, `ITEMS_AND_CREATURES.md`, `PIXELLAB_PROMPTING.md`).
3. **Obey all 10 Continuity Guardrails** below so earlier slices never break or require rewrites in later slices.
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
9. **Mandatory Static Sprite Gate (`3`-Candidate World/Loot / `2`-Variant Distinct Armor & Icons) & `8`-Dir Skeletons (All Slices):**
   - For new non-armor world/loot sprites (ores/veins, tools, weapons, biome tiles & props, creatures), **show `3` static candidates first and pause for the owner to pick `1` before animating or putting it in the game**.
   - Stay **8-direction**; for worn armor (`character_equipment` `make_item`: `Back`/`Wings`, armor revisions) propose **`2` clearly distinct structural variants (`A`/`B`) shown in `Front` (`S`), `Diagonal` (`SE`), `Side` (`E`), and `Back` (`N`) views** (`2` distinct icon views for approved armor icons) before `3`-clip `dress_animation`, and use standalone pre-dressed sheets for Skeletons.
10. **Single-Atlas 3D Weapon/Offhand Expansion & Medieval Magitech Prompting (Slices 11, 12, 16 & 17 → `weapon-cards.ts`):**
   - Mount all new weapons, shields, `0★–3★` fishing rods, staffs, crossbows, flintlocks, and Magitech devices as standalone `1`-dir static sprites (`3`-candidate gate, never `character_equipment`) packed into `weapon-cards.ts`'s single atlas (`512×512 → 1024×1024` so all armed humans & skeletons stay `1` visible + `1` `SHADOW_ONLY` draw call), supporting `+1..+3` `WeaponEnchantPlugin` and the Virtual Shopper (`progression.ts`).
   - Prompt magical staffs & Magitech strictly with physical medieval workshop materials (*dark wood, brass, bronze, iron + glowing rune/crystal core*) per [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md).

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
- [x] **Slice 8** — Dual-Atlas Multi-Biome Streamer (Desert, Snow, Undead), Standalone `8`-Dir Default `Skeleton`, `0★–3★` Leather/Metal Armor & Peck-the-Vein Ore Mining *(awaiting owner playtest; archived in [BUILD_LOG.md](BUILD_LOG.md))*
- [ ] **Slice 9** — Seamless In-World Main Menu (Zero-Load-Screen Run Transition) & Auto Save / Load (+ Permadeath Wipe & Cross-Bot Heirloom Stash)
- [ ] **Slice 10** — Expanded Camp Workbench (`Gold Shots`, Scrap/Ore Gear Forging), Herb Alchemy & `Back`/`Wings` Equipment Slots
- [ ] **Slice 11** — Water Terrain (Rivers, Bridges/Fords & Ponds), Pond Assets, `0★–3★` Fishing Rods & Stardew Valley-Style Fishing (`fishing.ts`)
- [ ] **Slice 12** — `W2` Offhand Shields & `1H` Elemental Staffs (`Fire`, `Ice`, `Lightning`, `Holy`) + Single-Atlas Expansion
- [ ] **Slice 13** — Boss Encounters (`#boss-hud`, Auto-Run Lock, `Divine Rescue` Boss Rule) & Confirmed Forest Biomes (`Undead` + Grave Robbing & `Grave Shovel`, `Sakura`, SFW `Blood`)
- [ ] **Slice 14** — "Halls of Torment"-Style Survival Arena (`150`-Mob Waves, Auto-Run Halt) & Run **`Traits/Talents`** Chooser (`#trait-picker`)
- [ ] **Slice 15** — Off-Road Secrets, Environmental Puzzles (`puzzles.ts`) & Modular Secret Mini-Locations
- [ ] **Slice 16** — Expanded Martial & Ranged Arsenal (`1H` Sword Subtypes, `2H` Hammers & Greatswords, Bow Subtypes & `1H` Crossbows)
- [ ] **Slice 17** — Black-Powder Firearms & `EP`-Fueled Medieval Magitech (`Flintlocks`, `Cannons`, `Energy Repeater / Auto Cannon / Accelerator`)
- [ ] **Slice 18** — World Lore, Story Progression, Cross-Bot Lore Codex & Seamless In-Engine 2.5D Cutscenes (`cutscene.ts`, `lore.ts`)

---

## Upcoming Slice Specifications

### [ ] Slice 9 — Seamless In-World Main Menu (Zero-Load-Screen Transition) & Auto Save / Load
*Why here:* Uses Slice 8 multi-biome chunk mounting so cold boot mounts the saved `(runSeed, chunkIndex, biome, branch)` live behind the Main Menu and protects runs across Slices 10–18 ([UI_AND_HUD.md](UI_AND_HUD.md), [COMBAT_AND_STATS.md](COMBAT_AND_STATS.md)).
- **Files:** `game/experiment/{save,main,state,bag,hud,world,director}.ts`, `game/index.html`
- **Deliverables:**
  1. **Versioned Auto-Save (`save.ts`):** Persist string-ID gear + `+1..+3` enchants, Bag + FIFO parcels, Gold, Level/XP/SP, Relics, Grace, Flask/Lantern tiers, buffs, and `(runSeed, currentChunkIndex, branchId, lane, distance)` on camp/loot/equip/chunk/`pagehide` checkpoints (filtering unknown IDs safely).
  2. **Permadeath Wipe & Heirloom Stash:** `0 HP / 0 Grace` wipes the active Bot save while keeping a small Starter Haven **Cross-Bot Heirloom Stash** (`[Open]` `1–2` slots).
  3. **Seamless In-World Main Menu:** Cold boot preloads once into the live 3D clearing/camp with the dressed Bot idle behind `Continue Run`, `New Bot`, `Inventory`, and `Settings`; tapping `Continue` / `Run` fades menu out (`~0.4s`), eases camera, slides HUD in, and jogs straight onto the road with **zero loading screen**.
- **Eval checklist:** Refresh mid-run to see the dressed saved Bot live behind the menu, tap `Continue Run` for a zero-load-screen transition, test `New Bot` confirm, and verify `0 Grace` wipes the Bot save while keeping the Heirloom Stash.

---

### [ ] Slice 10 — Expanded Camp Workbench, Herb Alchemy & `Back`/`Wings` Equipment Slots
*Why here:* Gives Slice 8 mined ores, scraps, and `HERB_BONUS_HOOKS` immediate camp sinks and unlocks `back`/`wings` ahead of Boss trophies ([ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)).
- **Files:** `game/experiment/{crafting,actor-sheet,camp,main,spawner,inventory}.ts`, `game/experiment/data/{items,loot}.ts`
- **Deliverables:**
  1. **Multi-Tab Workbench & Herb Alchemy (`crafting.ts`):** Add craftable `Gold Shots`, craftable `0★` Cloth/Leather/Metal gear (from scraps, `Spider Silk`, `Bronze`, mined ores), and grass-gathered `HERB_BONUS_HOOKS` camp elixirs (`3`-candidate icons).
  2. **`Back` & `Wings` Slots (`actor-sheet.ts`, `items.ts`):** Wire `back` (Cloaks, Capes, Quivers, Packs) & `wings` trophies with North/South layer sorting in `ActorSheet.compose()` (+ `EnchantArmorPlugin` `+1..+3`; `3`-candidate gate).
- **Eval checklist:** Craft `Gold Shots`, `0★` gear, and herb elixirs at camp; equip `Back` cloaks/quivers and `Wings` and verify North/South layering while running.

---

### [ ] Slice 11 — Water Terrain (Rivers & Ponds), Pond Assets, `0★–3★` Fishing Rods & Stardew Valley Fishing
*Why here:* Lands before Forest Biomes (`Slice 13`) so `ground.ts`/`prefabs.ts` natively generate rivers, bridges/fords, ponds, and biome fish across `Undead`, `Sakura`, and `Blood` Forests ([CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md), [WORLD_AND_PVE.md](WORLD_AND_PVE.md)).
- **Files:** `game/experiment/{ground,world,director,fishing,camp,weapon-cards,audio}.ts`, `game/experiment/data/{prefabs,items,loot}.ts`
- **Deliverables:**
  1. **Rivers, Bridges/Fords & Pond Scenery (`ground.ts`, `prefabs.ts`):** 2D world-UV rivers/ponds with wet banks + subtle shimmer/ripples, bridges/cobble fords at road crossings, water-bank collision, and `3`-candidate V3 Pro pond props (reeds, lily pads, stones, wooden docks, fish-ripple rings).
  2. **`0★–3★` Fishing Rods & Stardew Reel Bar (`fishing.ts`, `#fish-pop`):** `3`-of-a-kind combinable rods (`0★ Willow` → `3★ Masterwork Bronze`, enchantable & cast via `weapon-cards.ts`), chunk-local bobber pop-ups, cast → `!` bite → hold/release vertical Catch Bar vs biome fish AI (+ Sunken Treasure Chest bonus gauge), and Campfire fish cooking.
- **Eval checklist:** Approve `3`-candidate pond props, bridges, and `0★–3★` rods; cross river bridges, catch varied fish AI + sunken treasure in `#fish-pop`, and cook caught fish at camp.

---

### [ ] Slice 12 — `W2` Offhand Shields & `1H` Elemental Staffs (`Fire`, `Ice`, `Lightning`, `Holy`)
*Why here:* Builds on Slice 7 sockets + Slice 8 `Skeleton` enemies right before Bosses — giving Bots active Shield `Block`, `Holy` (`1.5×` vs Undead), and Virtual-Shopper Shield/Staff Bandit squads ([ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)).
- **Files:** `game/experiment/{weapon-cards,combat,projectile,state,stats,weather,vfx,audio,spawner}.ts`, `game/experiment/data/{items,progression}.ts`
- **Deliverables:**
  1. **Single-Atlas Expansion (`weapon-cards.ts`):** Grow packed weapon atlas (`512×512 → 1024×1024`, keeping `1` visible + `1` `SHADOW_ONLY` draw call across Slices 12–17), adding offhand shield carry/block (`HAND_3D_W2`) and `1H` staff cast poses.
  2. **`W2` Shields (`3`-Candidate Gate):** `Wood Shield` (`3s` HP shield), `Kite Shield` (`3s` HP shield + CC resist), and `Tower Shield` (high `BlockChance` + `3s` immunity bubble on long CD/EP).
  3. **`1H` Elemental Staffs (`3`-Candidate Gate):** *Fire* (`Blast`/`Hot`/`Flame`, `%` Burn), *Ice* (`Cold`/`Nova`/`Shatter`, `Frost → Freeze`), *Lightning* (`Lightning`/`Quick`/`Surge`, `Shock` + Storm sky-lightning attraction), and *Holy* (`Smite` `1.5×` vs Undead, `Mend`, high-EP `Heal` + enemy support priests).
- **Eval checklist:** Pick `3`-candidate Shield/Staff sprites; test `Sword+Shield`, `Staff+Shield`, `Dual Staff`, Storm `Shock` lightning, `Freeze` shatter, `Smite` vs Skeletons, and Virtual-Shopper Skeleton Warriors/Priests.

---

### [ ] Slice 13 — Boss Encounters (`#boss-hud`, Auto-Run Lock) & Confirmed Forest Biomes (`Undead`, `Sakura`, SFW `Blood`)
*Why here:* Combines Dual-Atlas streaming, Auto-Save, `Back`/`Wings` trophies, Rivers/Ponds, and Shield/Staff combat; full rosters & all `38` shelved static picks live in [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md).
- **Files:** `game/experiment/{director,world,weather,spawner,combat,hud,vfx,audio}.ts`, `game/experiment/data/{prefabs,authored-stamps,creatures,progression,items}.ts`
- **Deliverables:**
  1. **Boss System, `#boss-hud` & Boss-Safe `Divine Rescue`:** Auto-run halt until Boss defeat, arena bounds, top-center `#boss-hud` (`6c0b467b`, animated accessories), `0.7s–1.1s` telegraphs, bespoke SFX, `1–3` Chaos Gem drops, and `Divine Rescue` wiping adds + capped Boss chunk damage/stagger.
  2. **First Boss + Undead Forest First (Unshelve `38` Picks):** Animate picked `8`-dir Bosses & Undead mobs, modular Graveyard/Ruined Crypt mini-locations, low crypt fog carved by the `2×` Lantern, and `#grave-pop` Grave Robbing (`69b20551`) + rare `Grave Shovel`.
  3. **Sakura Forest & SFW Blood Forest:** `2`-concept static boards per biome prop/mob, then wire Sakura Forest (falling petals + petal ponds + modular ruins/shrines + Sakura Bosses) and strictly SFW Blood Forest (zero gore; weathered carcasses/bones + beast lairs + Beast Bosses).
- **Eval checklist:** Fight First Boss + Rotating Undead Bosses with `#boss-hud` and Boss-safe `Divine Rescue`, test `#grave-pop` (+ `Grave Shovel`), and cross `Undead`, `Sakura`, and SFW `Blood` Forests.

---

### [ ] Slice 14 — "Halls of Torment"-Style Survival Arena & `Traits/Talents` Chooser (`#trait-picker`)
*Why here:* Reuses Slice 13 auto-run arena lock + Undead/Forest monster pools + Slice 4 `150`-mob/`600`-projectile horde batcher + Slice 12 combat tags ([WORLD_AND_PVE.md](WORLD_AND_PVE.md)).
- **Files:** `game/experiment/{arena,traits,director,spawner,combat,projectile,hud,state,save}.ts`, `game/experiment/data/{prefabs,traits}.ts`, `game/index.html`
- **Deliverables:**
  1. **Survival Arena (`arena.ts`, `#arena-hud`):** Crossroads `Trial Grounds` / cursed stone-circle landmarks halt auto-run inside a wide circular arena (`360°` free kiting while auto-attacking) and stream escalating `60–150` mob waves + Arena Champion toward a Grand Arena Hoard (`2★–3★` Chests, Chaos Gems, Gold).
  2. **`Traits/Talents` Chooser (`traits.ts`, `#trait-picker`):** Arena wave/XP milestones auto-pause combat and present `3` medieval `Traits/Talents` cards (tag-driven melee shockwave, projectile split/pierce, cadence, shield thorns/riposte, elemental spread, crit lifesteal/EP-on-hit, orbiting blades; persisted in `save.ts`).
- **Eval checklist:** Survive escalating `100+` mob arena waves with `360°` kiting, pick build-defining `Traits/Talents` in `#trait-picker`, beat the Arena Champion, and verify auto-run resumption + Auto-Save persistence.

---

### [ ] Slice 15 — Off-Road Secrets, Environmental Puzzles (`puzzles.ts`) & Secret Mini-Locations
*Why here:* Layers exploration across all built biomes, rivers/ponds, and `1280px`-wide chunks without hurting AFK road auto-run ([LORE_STORY_AND_SECRETS.md](LORE_STORY_AND_SECRETS.md)).
- **Files:** `game/experiment/{puzzles,director,world,spawner,vfx,audio,save}.ts`, `game/experiment/data/{prefabs,authored-stamps}.ts`
- **Deliverables:**
  1. **AFK-Safe Off-Road Tells:** Subtle shoulder hints (mossy stepping stones, wisp trails, broken fence gaps, odd flower rings, `24%`-fade false tree curtains) leading observant players to hidden caches, shrines, and secret ponds.
  2. **Chunk-Local Environmental Puzzles (`puzzles.ts`):** Tap-interactive `(chunkId, localNodeIdx)` puzzles (brazier lighting sequences, runestone alignment, shrine bell chimes, mossy pressure plates, plinth offerings) with audio/VFX cues and `save.ts` solved persistence.
  3. **Modular Secret Mini-Locations (`3`-Candidate Gate):** Multi-sprite hidden sanctuaries across biomes (Fairy Rings, Sunken Vaults, Hermit Camps, Sealed Ossuaries, Hidden Sakura Tea-Shrines, SFW Bone Hollows) guarding rare chests, relics, and lore hooks.
- **Eval checklist:** Approve `3`-candidate secret/puzzle props, follow off-road tells without breaking AFK main-road auto-run, solve each puzzle type, and verify solved state persists across reload.

---

### [ ] Slice 16 — Expanded Martial & Ranged Arsenal (`1H` Swords, `2H` Hammers & Greatswords, Bow Subtypes & `1H` Crossbows)
*Why here:* Broadens martial/hybrid builds across all biomes and Slice 14 Arenas (automatically inheriting tag-based `Traits/Talents`; full catalog in [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)).
- **Files:** `game/experiment/{weapon-cards,combat,projectile,vfx,audio,hud}.ts`, `game/experiment/data/{items,progression}.ts`
- **Deliverables:**
  1. **`1H` Swords & `2H` Hammers/Greatswords (`3`-Candidate Gate, `2×` AoE on `2H`):** `Machete`/`Shortsword`/`Cutlass`/`Scimitar` (lifesteal)/`Dao` (backstab crit + anti-heal); `2H Hammers` (stun/knockback AoEs) & `2H Swords` (`Longsword`/`Katana`/`Claymore`/`Zweihander` crit `% HP & EP` Bleed + `3+`-target blink slash).
  2. **Bow Subtypes & `1H` Crossbows (`3`-Candidate Gate):** Innate bow pierce + `Multishot`/`Snipe`/`Giant Bow` bursts, plus `1H Hand Xbow` & `Xbow Repeater` (`5`-shot mag + reload CD, dual-wieldable or Sword/Shield + Xbow).
- **Eval checklist:** Pick `3`-candidate sprites; test `Dao` backstab, `2H` stun & crit-Bleed, Bow specials, and `Dual Xbow` / `Sword+Xbow` / `Shield+Xbow` reload loops.

---

### [ ] Slice 17 — Black-Powder Firearms & `EP`-Fueled Medieval Magitech
*Why here:* Late-road exotic workshop pinnacle fueled by Slice 8 ores, Slice 10 workbench, Chaos crystals, and deep `ENR`/`EP` builds; prompt strictly with medieval workshop materials + glowing rune/crystal cores ([ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md), [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md)).
- **Files:** `game/experiment/{weapon-cards,combat,projectile,vfx,audio,hud}.ts`, `game/experiment/data/{items,loot,progression}.ts`
- **Deliverables:**
  1. **Black-Powder Firearms (`3`-Candidate Gate):** `1H Flintlock Pistol` (haste), `1H Hand Cannon` (explosive AoE), `2H Flintlock Rifle` (high-velocity shot), and `2H Two-Cannon` (shotgun cone), with muzzle-smoke VFX & black-powder SFX.
  2. **`EP`-Fueled Medieval Magitech (`3`-Candidate Gate):** `Energy Repeater` (`30`-shot bolts + overheat & vent skill), `Auto Cannon` (rotary volley), and `Energy Accelerator` (continuous `EP` beam + `1.5×` Overload) on `weapon-cards.ts`.
- **Eval checklist:** Approve medieval-material `3`-candidate sprites (zero sci-fi plastic), test black-powder cone/explosive shots, `Energy Repeater` overheat/vent, and `Energy Accelerator` beam + Overload.

---

### [ ] Slice 18 — World Lore, Story Progression, Cross-Bot Lore Codex & Seamless 2.5D Cutscenes
*Why here:* Narrative capstone once all Biomes, Bosses, Secret Mini-Locations, NPCs, and Magitech artifacts exist, unifying the story without reworking cutscene hooks ([LORE_STORY_AND_SECRETS.md](LORE_STORY_AND_SECRETS.md)).
- **Files:** `game/experiment/{cutscene,lore,main,hud,world,audio,save}.ts`, `game/experiment/data/{lore,strings}.ts`, `game/index.html`
- **Deliverables:**
  1. **World Lore & Cross-Bot Lore Codex (`lore.ts`, `save.ts`):** Write concise waystone inscriptions, camp journals, NPC/Goblin Trader story beats, Boss epithets, and relic flavor; persist unlocked Lore Codex entries across permadeath (readable from Main Menu & `MENU`).
  2. **Seamless In-Engine 2.5D Cutscenes (`cutscene.ts`):** Zero-load-screen live camera pan/zoom, letterbox framing, actor choreography, lighting/fog shifts, bespoke stingers, and instant Tap/Hold-to-Skip for First Awakening, Boss Intros/Defeats, Biome Story Thresholds, and Secret Sanctum Unlocks (+ optional `3`-candidate V3 Pro vignette panels).
- **Eval checklist:** Experience zero-load-screen First Awakening & Boss Intro/Defeat cutscenes (including skip), inspect newly unlocked entries in the persistent Lore Codex after permadeath, and verify waystone/secret story beats.

---

### Explicitly Deferred (`[Deferred]` — Waiting Until Post-Great-Plan)
- **`5★` Item Star-Combines:** Waiting until post-Great-Plan (`3★` remains the combine cap throughout Slices 8–18).
- **Online Multiplayer:** Dark Souls-style road invasions and Pokémon-style Bot Battles wait until core gameplay, balance, and the post-Great-Plan sim/render code refactor are done.
- **Sprite Normal Maps:** Waiting until post-Great-Plan.
