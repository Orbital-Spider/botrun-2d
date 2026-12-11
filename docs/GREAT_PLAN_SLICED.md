# Botrun 2D — Great Plan (Sliced Execution Checklist)

Read this file whenever the owner asks to **"do the great plan"**, **"start/continue the great plan"**, or **"do the next slice"**. Keep under `32 KB` / `500 lines` (`< 500 chars/line`).

## Agent Slice-by-Slice Protocol (READ FIRST)

1. **Execute ONE slice at a time:** Find the **first unchecked (`[ ]`) Slice** below and implement **only that single slice** (unless the owner explicitly names multiple slices).
2. **Read owning docs first:** Read [ARCHITECTURE.md](../ARCHITECTURE.md) plus any `docs/*.md` relevant to the slice (`WORLD_AND_PVE.md`, `ITEMS_AND_CREATURES.md`, `PIXELLAB_PROMPTING.md`).
3. **Obey all 9 Continuity Guardrails** in the section below so earlier slices never break or require rewrites in later slices.
4. **Verify & update before stopping:**
   - Run `npm run build` (`tsc && vite build` + `/library/` postbuild) and fix any errors.
   - Mark the completed slice **`[x]`** in this file, sync `Current work` in [BOTRUN_DESIGN.md](../BOTRUN_DESIGN.md) (and [ARCHITECTURE.md](../ARCHITECTURE.md) if new modules landed), and verify touched docs stay `< 32 KB` / `< 500 lines` / `< 500 chars/line`.
   - **STOP and report what to playtest** so the owner can evaluate the slice before approving the next one.

---

## Cross-Slice Continuity Guardrails (Mandatory)

1. **`ActorSheet` Weapon Icon Fallback → 3D Floating Weapon Cards (Slice 1 & Slice 7 → `actor-sheet.ts`):** `ActorSheet.compose()` loads `weaponItem.icon` with a cached `32×32` canvas data-URL fallback so `0★–3★` weapons never turn invisible. When Slice 7 moves `W1`/`W2` onto independent **3D Floating Weapon Cards**, keep that fallback texture path intact for every weapon tier and leave `ActorSheet` compositing body + worn armor cleanly.
2. **Unified Canvas Pointer Router (Slice 2 ↔ Slice 3 → `main.ts`):** Live `main.ts` triggers ground-steer and cancels Bow draw on `pointerdown`. Build **one unified router** in Slice 2 (`short tap on pointerup < 16 px` = target-lock or ground-steer with auto-Camp Rest on arrival; `drag ≥ 16 px` = Slice 3 Loot Swipe preserving Bow draw; single-tap floating `.gather-pop` badges = walk-to-gather / Woodcutting) so Tap, Swipe, Bow Aim, and Gathering never conflict.
3. **Chunk-Local Harvest Node IDs (Slice 2 → Slice 6 → `world.ts`):** Key harvestable trees, rocks, grass, and firewood stacks by `(chunkId, localNodeIdx)` — never by global array index or raw world `Z` — so Slice 6's rolling 3-chunk recycling and `Z` rebasing need zero Slice 2 rewrite.
4. **External FIFO Container Queues & Auto-Sell Guard (Slice 1 ↔ Slice 3 → `bag.ts`):** Any `BagSlot` with `meta` stops stacking in `bag.ts`! Store `0★–3★` Chest & Material Pack drop queues in a typed map *outside* `BagSlot.meta` (`≤ 8` total stacked slots), and **exclude unopened Chests/Material Packs from `Mark for Sale` Auto-Sell**.
5. **Preserve Loose `ItemDrop` for Overflow & Manual Drops (Slice 3 → `spawner.ts`):** Route *enemy death loot* into `0★–3★` Chests & Material Packs, **but keep `spawner.ts`'s loose `ItemDrop` path intact** for `200/200` full-bag overflow spills and drag-to-drop onto the meadow. Add `Stone` & `Bronze` test stock to `Dev → Load 3★ Test Gear`.
6. **Per-Quad UV `SpriteBatch` for Pooled Humanoid Squads (Slice 4 → `spawner.ts`):** Each pooled `ActorSheet` holds all `27×8` frames. Draw squads sharing a pooled `ActorSheet` via per-quad UV `SpriteBatch` (not shared-UV `InstancedMesh`) so `30` skeletons on `1` sheet animate, face, and hit-flash independently in `1` draw call.
7. **Parry vs. Block Identity & Uniform `0★–3★` Weapons (Slice 1 & Slice 5):** Defense rolls run `Dodge (0 dmg, no QTE) → Parry (0-dmg weapon deflect + ~1.0s COUNTER! instant-crit QTE, ~3s horde CD) → Block (% dmg reduction, no QTE)`. Every base weapon line (`Club`, `Dagger`, `Hammer`, `Mace`, `Axe`, `Sword`, `Trident`, `Bow`) runs `0★ → 1★ → 2★ → 3★`.
8. **Stretch-Removal Invariants (Slice 1 & Slice 6):** `Divine Rescue` has **no per-stretch cap** and **no enemy-count gate** (unlocked in Slice 1: castable anytime `Grace ≥ 1`, even with `0` mobs around). In Slice 6: show `Distance · Biome` in `#top-left`, clamp southward bow-kiting above `[Behind]`'s south margin, and recycle the singleton Goblin Trader + Mule ahead when `> 1.5` chunks south.
9. **Mandatory `3`-Candidate Sprite Gate & `8`-Dir Skeletons (All Slices):** For **any** new sprite (icons, `Chaos Gem`, ores/veins, weapons, biome props, Skeletons, or Leather/Metal armor), **always show `3` static/standing candidates first and pause for the owner to pick `1` before animating or putting it in the game**. Stay **8-direction**; show all 8 angles on `3` `6`-gen `make_item` candidates before `dress_animation`, and use bare-fist `Lead Jab` (never `High Kick`) on Skeletons.

---

## Live Slice Progress

- [x] **Slice 1** — HUD, `0★–3★` Melee Weapon Combines, Gold Shots, Unlimited Divine Rescue, Trader Flask & Auto-Sell
- [x] **Slice 2** — Unified Touch Router, Auto-Spawning Single-Tap World Gathering & Tree Woodcutting Minigame
- [x] **Slice 3** — `0★–3★` Corpse Chests, Animal Loot Bags & `Wood/Stone/Metal/Bronze` Masterwork Arrows
- [x] **Slice 4** — `150`-Mob / `600`-Projectile Horde `SpriteBatch` Engine & Mobile Governor `[Experiment]`
- [x] **Slice 4.5** — Camp 2-Tier Button Pinning, `3s` Channeled Food Regen & `Well Fed`, Unarmed/Beast Multi-Variant SFX, `2×` Woodcutting Cut-Lines & Craft/Arrow/Scrap Sprite Refresh (`3`-Candidate Gate)
- [x] **Slice 5** — Expanded `4-Stat` + CC/Status + Parry `COUNTER!` QTE Engine, `EPB` Mobs & Telegraphed NPC Specials
- [x] **Slice 6** — Seamless 3-Chunk Procedural Road Treadmill, Seeded Director, Weird Deck & AFK-Safe Crossroads
- [ ] **Slice 7** — 3D Floating Weapon Cards (`W1`/`W2` Paper-Doll Arcs) & `+1..+3` Chaos Gem Equipment Enchanting
- [ ] **Slice 8** — Dual-Atlas Multi-Biome Streamer (Desert, Snow, Undead), `8`-Dir Modular Skeletons (`Lead Jab`), `0★–3★` Leather/Metal Armor & Peck-the-Vein Ore Mining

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
     - **Small Loose Stones (`32×32` small stone clusters only)** → `Stone` (feeds `1★` Stone-Tipped Arrows; `48px`/`64px` boulders & outcrops are non-gatherable and reserved for Slice 8 Ore Mining).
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

### [x] Slice 4 — `150`-Mob / `600`-Projectile Horde `SpriteBatch` Engine & Governor `[Experiment]`
- **Files:** `game/experiment/{projectile,spawner,actor-sheet,vfx,audio,world,combat,hud}.ts`
- **Deliverables:**
  1. **Pooled `ProjectileSystem` (`projectile.ts`):** Zero-GC `600`-slot SoA projectile pool rendered in `1` `SpriteBatch` draw call with `BUCKET_Z` / 2D spatial cell collision (shared by player arrows, enemy bows, spitters, and spells).
  2. **Batched Mobs, Adaptive `ActorSheetPool` & Damaged-Only HP Bars:** `SharedMobBatch` per active creature sheet; per-quad UV `HumanoidSquadBatch` *(Guardrail #6)* using adaptive `ActorSheetPool ≤ 6` (unique random outfits when `≤ 6` visible → `4` squad templates + `2` unique Leader/Treasure slots in hordes); `1`-draw-call `HpBarBatch` (hidden on undamaged grunts).
  3. **Horde Governor, Multi-Variant SFX Router + `Dev` Stress Test:** Floating damage text cap (`≤ 24` with `0.15s` per-target multi-hit merge), crowd-scaled hit particles, nearest-`40` crisp sun-shadow actor casters (+ batched contact shadows for overflow fodder), round-robin multi-sample `SfxPool` + combat SFX voice limiter (`≤ 3 voices / 45 ms`) with remade/varied hit & swing samples, and a `Dev` Menu **Horde Stress Test** (`60 / 150 Mobs + Bullet Wave`).
- **Eval checklist for owner:** Run `Dev` Horde Stress Test on PC & phone (`npm run phone`) to verify FPS, modular equipment visibility, independent animations, audio clarity, and screen readability at `150` mobs + `600` projectiles.

---

### [x] Slice 4.5 — Camp Button Pinning, `3s` Food Regen & `Well Fed`, Unarmed/Beast SFX, `2×` Chop Lines & Craft/Scrap Sprite Refresh
- **Files:** `game/index.html`, `game/experiment/{hud,camp,state,stats,combat,audio,woodcutting,crafting,inventory}.ts`, `game/experiment/data/{loot,creatures,strings}.ts`, `game/public/{hud,craft,equipment/icons,audio}/`
- **Deliverables:**
  1. **2-Tier Camp Popup Button Pinning & Large Skill-Slot Sizing (`index.html`, `hud.ts`):**
     - Keep all `#camp-actions` buttons **large (`~56–58px` tall, slightly bigger than `54×54` `W1`/`W2` skill HUD slots, native `32×32` icons — remove `.compact`/`.tight` shrinking)**.
     - Pin **`Rest / Continue` (`#camp-btn`) to the top row** and pin `Equip`, `Cook`, `Craft`, `Light Fire`, and `Trade` to the **bottom row** (`2` rows total; if bottom utilities wrap onto 2 rows on narrow screens, `Rest / Continue` jumps to the **top of the 3rd row** while `<output>` toasts lift above).
  2. **`3.0s` Channeled Food Eating → `3.0s` `Food Regen` Buff + `3★` `Well Fed` Buff (`loot.ts`, `state.ts`, `stats.ts`, `hud.ts`, `combat.ts`, `inventory.ts`):**
     - Replace instant flat-HP food healing with a **`3.0s` uninterrupted eating channel** showing a compact world-space progress bar on the Bot (matching the bow-draw bar style; canceled before consuming the item if damaged, moving/leaving camp, or opening another action).
     - Completing the `3.0s` eat consumes `1` food and grants a **`3.0s` `Food Regen` (`food_regen`) buff** (`+HP/s` & `+EP/s` with distinct per-food profiles: **Pork** = heavy HP, **Wolf** = balanced HP+EP, **Chicken** = light HP + brisk EP, **Egg/Scrambled** = modest HP + high EP).
     - Completing any **`3★` food** (`Golden Feast`) **also** grants a separate long-duration **`Well Fed` (`well_fed`) buff** (**`+10% Max HP`** + sustained bonus passive `HPregen`/`EPregen`, distinct from the `3.0s` burst), shown in `#top-left` with `.rpg-tip` details.
  3. **Unarmed Metallic-SFX Removal & Multi-Variant Beast Attack/Hurt Audio (`combat.ts`, `creatures.ts`, `audio.ts`):**
     - Stop playing `weapon_swoosh` when unarmed (`!hasWeapon`); add `3` non-metallic unarmed air/cloth swing WAVs + `3` bare-fist/kick thud WAVs.
     - Add `hurtSfx?: SfxName` to `CreatureDef.combat` (throttled through `audio.ts`'s `45ms` combat voice limiter) and generate **`3`-variant round-robin `attackSfx` & `hurtSfx` pools** via PixelLab `create_sound_effect` for weaponless beast families: **Fowl** (`Chicken`), **Livestock/Boar** (`Pig`, `Boar`, `Cow`), **Predators** (`Wolf`, `Bear`), **Arachnid** (`Spider`), and **Gelatinous/Fungal** (`Slime`, `Toadstool`).
  4. **Rhythmic Timed Swipe-and-Hold Two-Sided Woodcutting (`woodcutting.ts`):** `2×` target line thickness (`30px` corridor, `5.2px` dashed centerline), gentle `±3°` angle variation, timed beat gauge (`1.65s` beats), **quick swipe → `0.36s` hold at the end ring** repeating strikes on one side and switching sides at most **`1 / 2 / 3` times** (`8 / 12 / 18`-bar trees), and **Green** (`+2` clean) / **White** (`+1` half-good) / **Red** (`-1` chop bar Miss penalty) feedback.
  5. **Cozy Semi-Realistic Crafting Table, Arrow & Scraps Sprite Regeneration (`3`-Candidate Gate First!):**
     - Follow [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md) (`warm [hue]. semi-realism. slightly desaturated colors. warm lighting.`) and **Guardrail #9**: generate and present **`3` static candidates per sprite** for owner selection **before** replacing any file in `game/public/`:
       - **Crafting Table (`2`):** `hud/craft.png` (`32×32` icon) & `craft/workbench.png` (top-down workbench surface).
       - **Arrows (`8`):** `0★` Wood, `1★` Stone, `2★` Metal, `3★` Bronze (`32×32` `ammo-arrow-0..3.png` icons + horizontal `craft/arrow-long-0..3.png` workbench sprites).
       - **Scraps & Bronze (`7` — `Rusty Metal Scraps` retired in favor of `Stone`):** `32×32` icons for `Linen Rag` / `Bound Cloth` / `Burlap Rag` (kept), `Wood Scraps` (`A`), `Metal Scraps` (`R2-A`), `Leather Scraps` (`R2-A`), and dedicated `Bronze` (`R3-B` w/ broken armor fragments).
- **Eval checklist for owner:** Test top-row `Rest/Continue` vs large `56px` bottom-row camp buttons, eat `0★–3★` foods at Camp (`3s` bar → `3s` HP/EP regen + `3★` `+10% Max HP` `Well Fed`), fight unarmed & against every beast species to verify zero metallic unarmed sounds and varied beast attack/hurt SFX, chop a tree with `2×` thick cut-lines, and inspect the picked Craft/Workbench/Arrow/Scrap/Bronze sprites in-game.

---

### [x] Slice 5 — Expanded `4-Stat` + CC/Status + Parry QTE, `EPB` Mobs & Telegraphed NPC Specials
- **Files:** `game/experiment/data/{progression,creatures,items,strings}.ts`, `game/experiment/{stats,state,combat,spawner,vfx,hud}.ts`
- **Deliverables:**
  1. **Expanded `4-Stat` Children + CC/Status Runtime + Parry QTE:** Add `CCchance` (`Level`), `PierceCount` / `CCduration` / `EfctChance` / `CCbreak` (`PWR`), `CastSpeed` + nerfed reflex `BlockChance` (`SPD`), `EfctDuration` / `AbilityRegen` (`ENR`), subtle `LCK` proc nudges, and separate `ParryChance`.
     - Wire runtime `stun`, `slow/frost`, and `bleed/burn/venom DoT`, update `#stats-sheet`, and add the **`0`-dmg Parry (`SPD > Level`, rare early) → circular `~1.05s` `COUNTER` `100%`-Crit QTE** above `#hud-lower` (`6.5s` horde CD, zero AFK penalty; *Guardrail #7*) with **bespoke satisfying steel-ring Parry deflect + lethal `COUNTER!` riposte SFX** (plus CC/status & NPC `0.6s` wind-up telegraph SFX via PixelLab `create_sound_effect`).
  2. **Unified `EPB` Spawner, Mutations & Lucky Treasure Mobs:** Put every NPC & animal on `computeActorStats()` and scale encounters via $\text{EPB} = \text{Count}^{0.75} \times (\text{BaseCost} + \text{Level} + \text{GearOrAffix})$ + Encounter Profile weights (*Duelist*, *Elite Pack*, *Loot Squad*, *Swarm*, *Bullet-Hell*).
     - Includes Humanoid Virtual Shopper (weapon priority, star combines, shared squad kits), `0★–3★` **Beast Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous/Spitter*), shimmering **Lucky Treasure Mobs** on high-`LCK` rolls, and consolidated pack drops.
  3. **Telegraphed Higher-EP NPC Weapon Specials:** Armed NPCs with sufficient `MaxEP` cast their weapon's Special Ability (`1.75×–2.5×` EP cost) with a **`~0.6s` red ground telegraph + cast bar** (scaled by `CastSpeed`) and a **`≤ 2–3` concurrent horde cast cap**.
- **Eval checklist for owner:** Feel early-to-late `EPB` progression, test Parry `COUNTER!` crits, dodge `0.6s`-telegraphed NPC weapon specials, hunt a Lucky Treasure Mob, and inspect expanded stats in `#stats-sheet`.

---

### [x] Slice 6 — Seamless 3-Chunk Treadmill, Seeded Director, Weird Deck & Crossroads
- **Files:** `game/experiment/{rng,director,ground,world,spawner,combat,camp,audio,hud,main}.ts`, `game/experiment/data/{prefabs,authored-stamps}.ts`, `game/public/{hud,audio}/`
- **Deliverables:**
  1. **Seamless `2×`-Wide 3-Chunk Ring Buffer & 2D World-UV Ground Painter:** Rolling `3 × 1280×2048` shadow-receiving ground chunks (road width unchanged `~28–34px`), time-sliced `128`-row/frame 2D world-UV dirt + `C1` road + smooth camp turnouts + 360° pixel-art grass overhang (`21940b27`) via WebGL2 `texSubImage2D`, south eviction & kite clamp, Trader recycling, `#top-left` `Distance · Biome` *(Guardrail #8)*, silent `Z` rebase at `20,000`, and `640×3648` `?editor`.
  2. **Per-Bot Procedural Director, Hand-Painted Stamp/Chunk Hooks & Weird Deck:** Fresh `nextDistinctRunSeed` road per Bot from `Chunk 0` (no repeated fixed starter layout), `?editor`-compatible `AUTHORED_AREA_STAMPS` & `AUTHORED_FULL_CHUNKS`, seeded `Grasslands → Forest → Randomized` curve, `≤ 2`-chunk Camp pity floor + early Bandit Boss Camp (`Ch. 1` or `2`), removed `#camp-btn`, and the 5-card **Shuffle-Bag Weird Event Deck**.
  3. **Wide-Angle `2/3`-Way AFK-Safe Crossroads + Dark Souls Location Reveal & Unique Music:** Wide-angle (`x = 180..1100` + seam tapers) `2`-way & `3`-way Crossroads (`Direction + Color + Pixel Icon + Name`, Candidate C `hud/xr-skull.png` for `Warlord's Pass`; zero input auto-follows `Main Road`), triggering a non-pausing **Dark Souls `#location-reveal` banner + stinger after `30s` of active running** and crossfading into that destination's unique chill medieval music track `~12.5s` later.
- **Eval checklist for owner:** Run seamlessly across `25+` chunks (`Z`-rebase & zero stutter), test active vs AFK Crossroad choices (`30s` Dark Souls location reveal + `~42.5s` unique location music), verify zero camp/road tiling seams and distinct new-Bot roads.

---

### [ ] Slice 7 — 3D Floating Weapon Cards (`W1`/`W2`) & `+1..+3` Chaos Gem Enchanting
- **Files:** `game/experiment/{weapon-cards,actor-sheet,combat,spawner,inventory,vfx,hud,bag}.ts`, `game/experiment/data/{items,loot,strings}.ts`
- **Deliverables:**
  1. **3D Floating Weapon Cards ("Paper 3D Doll" `W1` / `W2`):** Replace `ActorSheet`'s flat 2D `stampWeaponRow`/`stampBowRow` placeholder with two independent 3D weapon quads floating beside the actor billboard (`1` flat sprite/weapon, `2` frames for bows: relaxed & drawn; **verify all 8 holding directions — melee gripped at hilt/haft, bows always gripped by the middle riser**; slight tilt or `2px` thickness so `90°` edges never vanish, batched for Slice 4 hordes).
     - Animate distinct 3D attack arcs around the actor (slashes, stabs/jabs, overhead slams, `360°` whirlwinds, bow pulls) with natural 3D depth sorting (passing behind back / in front of chest), crisp ground shadows, and 3D blade-tip slash trails; stripping weapons off `ActorSheet` also increases `ActorSheetPool` armor-cache hits.
  2. **`+1` to `+3` Chaos Gem Equipment Enchanting:** Add `Chaos Gem` loot/test stock and UI to enchant any armor piece or weapon up to **`+3`**, with rising failure odds that **consume the `Chaos Gem` and lose previous enchants on that item** (resets to `+0`, base item survives) plus forge/shatter SFX & feedback.
  3. **Escalating Per-Piece `+1..+3` Enchant Visuals:** Render tier-escalating **glow, animated shader shimmer, and particles** per individual enchanted armor layer (composited/masked per worn piece, never tinting unenchanted pieces or bare skin) and directly on enchanted 3D Floating Weapon Cards & blade tips.
- **Eval checklist for owner:** Dual-wield, cleave, thrust, whirlwind, and shoot bows with 3D Floating Weapon Cards (checking 3D arcs, shadows & horde FPS), enchant armor & weapons `+1 → +3` with Chaos Gems (including failure reset), and inspect per-piece glow/shader/particles.

---

### [ ] Slice 8 — Multi-Biome Streaming (Desert, Snow, Undead), `8`-Dir Skeletons, Leather/Metal Armor & Ore Mining
- **Files:** `game/experiment/{world,weather,mining,actor-sheet,spawner}.ts`, `game/experiment/data/{creatures,items,loot}.ts`
- **Deliverables:**
  1. **Dual-Atlas Biome Streamer & Weather Modes:** Cap resident biome `SceneryAtlas` textures at `≤ 2` (`Current` + `Incoming`), crossfade `512–1024 px` biome borders, and add Desert (amber heat-dust, sand streaks), Snow (snowflakes, cold mist carved by campfires), and Undead (green/violet crypt fog) presets.
  2. **`8`-Dir Rig-Shared Modular Skeletons (Bare-Fist `Lead Jab`, Never `High Kick`):** Present **`3` standing `8`-dir Skeleton candidates** (`create_character_state` `15` gens each off `e4c8a309`) for owner pick *(Guardrail #9)*, then run the pose-locked `Running` (`8` gens) Cloth-layer alignment check on the picked candidate.
     - Complete `Running`, `Cross Punch`, **`Lead Jab` (used by unarmed Skeletons even when armored — never `High Kick`)**, and `Falling Back Death`, dressing `Lead Jab` across `Cloth`, `Leather`, and `Metal` so armored unarmed Skeletons jab cleanly *(fallback to `3–4` fixed pre-dressed Skeleton sheets `~140` gens only if rig-sharing fails badly)*.
  3. **Confirmed `0★–3★` Leather & Metal Armor (`3`-Candidate Gate) + Ore Mining (`mining.ts`):** Generate `0★→3★` **Leather** & **Metal** ladders ([ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)) on `8`-dir `e4c8a309`, **showing `3` `6`-gen standing candidates (all 8 angles) per piece for owner pick before animating or wiring in game** *(Guardrail #9)*, plus `3`-candidate **Ore Veins** with **"Peck-the-Vein"** mining (Iron, Bronze, rare ores).
- **Eval checklist for owner:** Pick from `3` candidates on all new Skeleton/Leather/Metal/Ore sprites before animation/integration, fight dressed Skeleton hordes (including armored bare-fist jabs), cross Desert/Snow/Undead biomes, and mine Ore Veins.
