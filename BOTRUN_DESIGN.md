# Botrun 2D — Core Design Spine

Owner's latest decisions override older notes. Untagged rules are **confirmed current design**; unconfirmed items are tagged `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`.

> **LLM Chunk & Scaling Rule:** Keep every doc under **`32 KB` and `500 lines`** (target `12–24 KB`, max `500 chars/line`) so it fits in one `read_file` chunk (`46,080 B` / `800 lines`) with high-recall attention. State each rule in **one** doc only. When any section or MMO catalog (items, mobs, skills, crafting, zones, music/SFX, lore) exceeds ~80–100 lines or this file nears `28 KB`, split it into `docs/<TOPIC>.md` and register it below.

## Document Router (Read on Demand)

| Document | Scope | When to read |
| :--- | :--- | :--- |
| `BOTRUN_DESIGN.md` *(this file)* | Core loop, mechanics, stats, combat, camp, UI/HUD, audio, open questions, `Current work` | Always read first before planning or changing gameplay, progression, or UI |
| [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md) | Creature & NPC drop table, `0★–3★` Cloth & weapons catalog, 70% scrap matrix, chests, recipes | When adding or tuning mobs, items, loot odds, scraps, gear tiers, buffs, or recipes |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module layout, Babylon.js camera/lighting/shadow/batching invariants, dev server, handoff | Before modifying TypeScript code, shaders, rendering, or builds |
| [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md) | Visual style, PixelLab prompt formula & canvas sizes, 5–6 clip human budget, scenery & camps | Before generating/packing art, icons, equipment sheets, or map scenery |
| [docs/MAP_EDITOR.md](docs/MAP_EDITOR.md) | Desktop `?editor` tools, `[id, x, row, scaleX?, scaleY?]` format, shadow tuning, `testSave` guard | Only when touching `editor.ts`, `placements.json`, `shadows.json`, or editor saves |
| [docs/BUILD_LOG.md](docs/BUILD_LOG.md) | Chronological archive of completed slices & commits (`2026-12-04` onward) | Only when checking historical decisions/regressions, or archiving finished `Current work` |

---

## Core Concept & Endless Road

- **Premise:** Portrait-mode, top-down medieval fantasy RPG for mobile. You guide one faceless human — the **Bot** — north along an endless road. The Bot runs and fights autonomously; you manage equipment, target priority, ability timing, consumables, and camp stops. Losing a Bot matters because gear and choices turn a blank character into someone recognizable.
- **Start & primary mode:** A new game opens in a quiet launch area with one blank-faced Bot in beige boxer shorts (`Run` and `Inventory`). `Run` transitions smoothly onto the road. **Endless** is the primary mode — continuous road stretches with no timers or mandatory inter-section screens.
- **`Play` vs `Dev` mode (toggled in `MENU`):**
  - **`Play` (default):** Endless northbound auto-run and auto-combat. Tapping empty ground briefly steers toward that spot (golden ring) before resuming northbound travel; tapping an enemy locks it as the **priority target** (red ring).
  - **`Play` starter loadout:** `Lv. 1`, boxers, `Wooden Club (0★)` in `W1`; bag holds `1× Wolf Meat`, `1× Wooden Chest`, `Rusty Shank (0★)`, `1× Firewood`, `1× Dry Grass`; `25G`, `0 Grace`, and all 3 HUD artifact slots empty.
  - **`Dev`:** Direct tap-to-move, unrestricted equipping anywhere, and `MENU → Load 3★ Test Gear` (`3★` Cloth set, dual weapons, `0★–2★` Cloth tiers, `Short Bow` + `Recurve Bow`, `20` arrows, bulk crafting test stock of `300+` Firewood / `1,200` Feathers / `100+` Wood/Rusty/Metal Scraps, `Egg`, `Raw Chicken`, sample wildlife loot, all 3 HUD artifacts unlocked, `120G`, `3 Grace`).
- **Jog vs Sprint pacing:** Out of combat, the Bot and all NPCs/wildlife travel at **Jog** (`60%` of sprint: Bot base `55 px/s` jog vs `92 px/s` sprint). Entering aggro/engage range shifts both the Bot and aggroing NPCs into **Sprint** (matching clip speed and footstep cadence). `SPD` scales Jog and Sprint proportionally.
- **Road stretches & biomes:** 3-chunk `640×10,944` ref-px road (`3 × 640×3648`, rows `3648` south meadow to `-7296` north forest) with **5 roadside camps** per stretch (3 southern meadow, 2 northern forest at `row -1840` and `row -5420`). Sparser wildlife leaves peaceful running stretches; **Human Bandits** are rare, high-reward encounters. Reaching the northern crest advances seamlessly into `St.2`, `St.3`, …
- **Stretch difficulty & fixed species stats:**
  - Difficulty rises on `St.2+` through **enemy density and extra Bears/patrols**, never by inflating creature stats with Bot level or stretch number.
  - Each species keeps fixed stat ranges with natural individual variation (lean vs alpha Brown Bears challenge up to ~`Lv. 10`; Bandits roll early grassland/forest stats and Cloth gear, structured for future bandit spawn/strength control).
  - Killed mobs stay dead until the next stretch repopulates the road. Threats must stay readable on a small screen.
- **Time, 3D fog & cozy weather:**
  - Continuous `10m` cycle: `4m Day` → `1m orange Golden Hour Dusk` → `4m moonlit Night` (with dry-night fireflies) → `1m blue Dawn`.
  - World-anchored 3D mist (`Fog: Off / Low / Mid [default] / High`) is carved dynamically by lit campfires and bright VFX; clear sunny days stay fog-free, while cool blue-white daytime mist rolls in only on Cloudy/Rain/Storm days.
  - Organic 5-state weather (`Auto / Clear / Cloudy / Drizzle / Rain / Storm`) crossfades 3D rain streaks, ground puddle splashes, lightning flashes + delayed stereo thunder, and rain/wind ambience.

---

## Combat, Weapons & Bows

- **Classless auto-combat & cleave:** Weapons and armor mix freely. Ordinary fights resolve automatically; player basic melee attacks cleave in a short **AoE** to hit clustered mobs.
- **Dual-wield & active weapon specials (`W1` / `W2`):**
  - Equipped 1H weapons stamp visibly into both hands via per-frame hand sockets (`+5%` `CritChance` while dual-wielding; empty hand = blank HUD slot, no fallback).
  - Unlock thumb-reachable skills (`Crushing Blow`, `Flurry Stab`, `Whirlwind Cleave`, `Piercing Shot`; `Power Strike` VFX is built and reserved) costing **3× higher EP** (`42–60 EP` base, scaled by `EPcostMult`), making EP gear, `Fresh Milk`, and `Golden Potion` build-defining.
- **Skill targeting & input rules:** Tapping `W1`/`W2` (or bow `Shot`) fires immediately if the target is in range, or locks the nearest **on-screen** enemy and sprints in to cast on arrival (`"No target"` toast only when no enemy is on screen). Taps within the final `0.05s` of cooldown fire cleanly; arriving short on EP cancels with a `Need N EP` toast; tooltips show Power-adjusted EP cost.
- **Two-handed Bows:**
  - **Equip & HUD slots:** Equipping a bow empties and locks `weapon2`; equipping any 1H weapon removes the bow. `W1` holds `Piercing Shot` (`155px` line attack hitting every enemy along its line); `W2` holds **Shot** (`122px` regular attack) showing the loaded arrow stack (`icon`, `★`, `×N`). The Bot still shoots automatically in ordinary fights; tapping `Shot` fires on demand via skill targeting.
  - **Stop-to-shoot cycle:** Both `Shot` and `Piercing Shot` run `stop → aim → draw → release → recover` (`0★` base: aim `0.25s`, draw `0.45s`, recover `0.2s`, plus `0.75s` inter-shot pause; higher stars shorten aim/draw and `SPD`/Haste scales all timings), showing a thin brown shot bar under the Bot. EP/cooldown/arrow spend on release; steering away cancels free, and if the target slips out of range mid-draw, Bot steps closer (`0.6×` speed) while holding draw.
  - **Play-mode kiting, provocation & loot priority:** Ranged hits provoke targets for `8s`. When a hostile mob is within `110px` and Bot isn't mid-draw, Bot finishes release and retreats one committed `95px` along the road (max `1.4s`) once per shot; a threat within `80px` during `aim` cancels aim to retreat first. Bow loot-pickup radius widens (`230px` vs `54px`), and in `Play` mode Bot loots nearby drops before firing on unprovoked passive wildlife.
  - **Arrows (`0★–3★`) & melee fallback:** Every shot (`Piercing Shot` included) spends `1` arrow, highest star first, adding flat damage (`+2 / +4 / +7 / +10` for `0★–3★`). Arrows fly as pooled projectiles and benefit from `Gold Shots`. With `0` arrows, `Shot` greys out, `Piercing Shot` disables, and Bot melee-bashes with the bow for weak damage. Arrows stack, sort after weapons in `Weapons` tab, and never 3-of-a-kind combine.
- **Combat feedback:** Melee swings render a white fading swoosh arc + SFX. Hits spawn large (`3×`) `600`-weight 3D parabolic arcing damage numbers; critical strikes show `N!`, hit spark particles, and subtle camera micro-shake (never a text toast).

---

## Camp, Fire, Cooking & Crafting

- **Camp rest & camp-only equipping:** While resting at camp, ground taps freely walk the Bot around camp without ending rest; run resumes only via **Continue Run** or walking far from the fire. Opening Inventory at a lit camp auto-enters Camp Rest; opening Inventory at a cold camp pauses the Bot in place. **Equipping/unequipping gear is camp-only in `Play` mode** (lit or cold camp both count; outside camp Inventory is Bag-only, though 3-of-a-kind **Combine** works anywhere).
- **Campfire burn states & lighting:** Roadside camps spawn with lit fires (`45–240s` burn, ≥1 lit and ≥1 cold per stretch) or cold pits. Rest and cooking require a lit fire. Cold pits light using **1–3 Firewood** (more wood = longer burn; from drops, chests, Trader) + **5 Kindling of any type** (`Dry Grass`, `Battle Scraps`, or `Wood Scraps` — consumes selected/least-owned first and spills across kindling types; weapons/armor never burn; stoking lit fires is not used).
- **Shared camp UI styling:** Action buttons (`Rest / Continue`, `Cook`, `Light Fire`, `Craft`, `Trade`) and popups (`Cook`, `Light Fire`, `Craft`) render centered below the Bot and strictly above `#hud-lower` (`--hud-bottom`), using `70%` black (`rgba(0, 0, 0, 0.7)`) translucent panels, neutral `#6b5a42` borders (no green/orange outlines), compact `44×48` slots, pixel-art sprites, and outside-meadow tap-to-close.
- **Campfire cooking:**
  - `Cook` hides when holding no raw cookable food. When ready to cook at a lit fire while not yet resting (`!atCamp`), **only `Cook` appears (`Rest` hides)** and opening `Cook` auto-enters Camp Rest.
  - Cooks `1` piece at a time on a tall `54px` interactive heat gauge (inline header result; auto-closes when raw food runs out).
  - Outcomes: **Burned** (destroyed) or `4` star tiers with distinct SFX and rising HP restore (`0★ Lukewarm` wide forgiving zone, `1★ Charred`, `2★ Savory`, `3★ Golden Feast` tight center).
- **Camp crafting & workbench mini-game (`game/experiment/crafting.ts`):**
  - **Access & batch UI:** Available at **any camp (no lit fire needed)** via `Craft` button; pauses the Bot like cooking. Shows data-driven `RECIPES` (see [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md)), `owned/needed` slots, a scrap picker previewing output star, batch buttons (`5×` / `10×` / `20×` = `1 / 2 / 4` units), and `CRAFT`.
  - **Workbench timing:** After a `3-2-1-GO!` (`2.1s`) countdown over the horizontal item sprite, `54px` closing-ring (`1.68s / 1.6s / 1.5s`, `0.15s` late grace) tap marks spawn on item parts (tip, shaft, fletching) without spatial overlap (`≥20%` width apart): **Perfect** (on close), **Good** (early), **Miss** (too early/expired), with part VFX + SFX.
  - **Difficulty & yield:** Wood `3` marks, Rusty `4`, Metal `5` (multiplied by batch size `1 / 2 / 4`). `0 Miss` yields full `5 × batch` arrows; each `Miss` loses `1` arrow; **all Perfect** adds `+1★` (max `3★`).

---

## Stats, Progression & Loot Rules

### 4-Stat Parent/Child System (`game/experiment/stats.ts`)

Leveling grants **`+3 SP`** (`UnspentSP`), allocatable only to `PWR`, `SPD`, `ENR`, or `LCK` (`Level` is unmodified).
- **Parent:** `(Base + AddMods) * (1 + MultBonus)` *(in `StatModifiers.mult`, `0.10` = `+10%`)*
- **Child:** `(Base + ParentCurrent * ScalingFactor + AddMods) * (1 + MultBonus)` *(exact scaling factors & costs `[Open]` for tuning)*

| Parent (Color) | Derived Child Stats | Notes |
| :--- | :--- | :--- |
| `Level` *(auto)* | `Accuracy`, `AttackEPcost` | Scales passively with character level |
| `Power` (`PWR`, Red) | `DamageAmp`, `EPcostMult`, `CritChance` | `EPcostMult` scales above `1 PWR`; dual-wield adds `+5%` `CritChance` |
| `Speed` (`SPD`, Blue) | `BlockChance`, `DodgeChance`, `MoveSpeed`, `AttackSpeed` | `MoveSpeed` scales both Jog and Sprint |
| `Energy` (`ENR`, Green) | `MaxHP`, `MaxEP`, `HPregen`, `EPregen` | Sustains health pool and `3×` EP weapon specials |
| `Luck` (`LCK`, Yellow) | `DropRateMult`, `RareFindMult` *(+ slight `CritChance` & `DodgeChance`)* | Scales drop odds, intact bandit gear (`30%→55%`), chest tiers, relic/Grace finds, lucky gold |
| *Childless combat* | `CritDmgMult`, `BlockDmgRdct`, `MinBasicAtkDmg`, `MaxBasicAtkDmg` | Modified directly by gear/buffs |

- **Future children `[Proposal]` (`BR_Stat_Concepts.txt`):** `CCchance`, `PierceCount`, `CCduration`, `EfctChance`, `CCbreak`, `CastSpeed`, `EfctDuration`, `AbilityRegen`.

### Core Loot & Equipment Laws

Full creature stats/drops, `0★–3★` Cloth names, weapon/arrow tiers, scrap mappings, and recipes live in [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md). Core invariants:
- **Visible modular equipment:** Each worn piece renders independently over the boxer-clad Bot (`10` slots, offscreen composited per human). **No physical/magical resists and no durability** — armor adds HP, EP, and Stat bonuses only.
- **3-of-a-kind star combine (`0★–3★`, `5★` `[Deferred]`):** `3` matching gear copies at the same star (bag + equipped) combine into `1` next-star piece, upgrading stats (`[Open]` step sizes), `32×32` icon, and worn sprite (`0★` partial → `3★` thick padded). Arrows do **not** combine.
- **70% Bandit gear destruction:** Defeated Bandits destroy `70%` of worn gear into material/condition-matched scraps (`Battle`, `Wood`, `Rusty Metal`, `Metal`, `Leather`) at base Luck (`30%` intact base → `55%` cap with `LCK`).
- **Gold & chests:** Only Human Bandits, Brown Bears, and Walking Toadstools drop Gold. Unopened **Wooden**, **Red and Gold**, and **Prismatic** chests stack in bag until tapped.
- **Goblin Trader & Pack Mule:** Spawns randomly at camps (`5–20m` stay), travels mostly off-road with occasional road crossings, plays spoken English quips, and gates Shop/Sell access by proximity.

---

## Inventory, Trader & Gameplay HUD

### Left-Docked Portrait Inventory (`game/experiment/inventory.ts`)

- **Live non-pausing layout:** Docks left (`min(304px, calc(100% - 76px))` wide down to `#hud-lower`) in `70%` black (`rgba(0, 0, 0, 0.7)`), keeping the right meadow, lower HUD, `#top-left` distance/FPS/buffs (drawn above bag), and auto-run/combat live. Bottom-right HUD Bag button switches to `CLOSE ×` (tapping open right meadow also closes).
- **Camp paperdoll vs Run bag-only:** At camp (`Play` mode, or anytime in `Dev`), top area displays `[Left equip col 42px]` – `[Center panel: Bot Lv. N + exact 2×64 live Bot preview + color-coded 2×2 PWR/SPD/ENR/LCK grid with tap-to-inspect derived stats]` – `[Right equip col 42px]` (SP spends exclusively via HUD `#lvl-box`). Outside camp (`Play` mode), shows **Bag only**.
- **Folder tabs & `200`-slot adaptive grid:** `4` tall (`42px`) connected folder tabs (`All`, `Armor`, `Weapons`, `Misc`; active tab merges into grid background; combinable dots) above a `5-column` `1:1` square `200`-slot scrollable grid (extensible later; shows max fitting whole rows at Camp — resizing cleanly for Sell Area — and `1–3` exact filled rows while running, scrolling above `3`; no separate Bag header/tip bar).
- **Auto-sort, stacking & borders:**
  - Auto-sorts by type: Relics/Grace → Chests → Weapons *(+ Arrows in `Weapons` tab)* → Armor → Food/Drinks → Firewood/Kindling → Other Loot.
  - Non-equipment stacks by ID (`×N` badge; tap uses/opens `1`; drag-to-sell sells full stack); gear stays `1`-per-slot at native `32×32` with immutable slot `uid`s.
  - **Full-bag (`200/200`) overflow:** Excess chest rewards, crafted arrows, cooked food, and unequipped `W2` off-hands spill onto the ground at the Bot's feet (`1.5s` pickup-settle guard); uncollectable ground items are skipped by auto-loot (`"Bag is full"` walk-over toast) so `Play` auto-run never stalls.
  - Common `0★–1★` items use neutral dark borders; glowing outlines are reserved for `2★` blue, `3★` gold, HUD Relics, Grace, unopened Chests, and green combinables.
- **Combine, inspect & drag gestures:**
  - Vertical swipe scrolls; horizontal drag grabs an item to **drag-to-drop** onto the right meadow (with a `10m` / `600s` pickup-ignore guard so intentional drops stay left alone) or sell.
  - **Hold** any item (Bag, Equipped, Shop) to open an upper-viewport (above-thumb) RPG info card (stats, stars, skill, effects, gold value).
  - **Tap-to-combine:** `3` matching gear items highlight green with floating green sparkles — tapping any of the `3` combines immediately (upgrading equipped gear in-place) with forge burst VFX and escalating chime SFX.
- **Goblin Trader Shop & Sell Area:** Hidden unless near the Goblin Trader (`Trade` opens Inventory with both enabled, without auto-opening Shop). Drag items onto the yellow **Sell Area** (floating sprite follows finger) to sell; drag/tap `▼`/`▲` handle to pull the opaque **Shop drawer** over only the `5×5` bag grid (`WEAPON`/`ARMOR`/`MISC` tabs, `3×2` grid rolling `52/30/14/4%` `0★–3★` gear nudged by `LCK`, `10G` `REFRESH`).

### Gameplay HUD (`BR_gameplay_UI_5_Concept.png` Proportions)

- **Upper-left (`#top-left`):** Distance, compact FPS readout, and buff icons with duration bars + countdown labels below (`10m`..`1m`, then `59s`..`1s`). Consumable buffs last **`10m` (`600s`, refresh on reuse)**; combat procs stay short (`Flurry Stab` `3s` Haste, Grace `2.5s` invuln). **Long-press** any buff icon for a non-pausing info popup.
- **Upper-right stack:** `MENU` (`Mode: Play/Dev`, `Load 3★ Test Gear` in Dev, integer-scale `Res W×H`, `Full screen`, `Time`, `Fog`, `Weather`, `Audio`), `SOUND/MUTED`, and `PAUSE/PLAY` (`P`, ducks audio to `15%`).
- **Lower HUD — 7-Button Action Row (left → right):**
  1. **Gold Shots** *(artifact-unlocked; empty until used from bag)* — Lineage 2 Soulshot toggle: level-scaled flat gold per hit (`1 + Level` G) for **`2×` damage** (melee & bow), weapon glow-up + golden/white starburst hit VFX & bass-warmed SFX.
  2. **Food Slot** & **3. Drink Slot** — WoW-style square auto-slots loading highest-HP food and highest-EP drink in bag (`★` + `×N`, empty dark when out; tap consumes `1`).
  4. **Golden Potion** *(artifact-unlocked)* — cyan-elixir flask instantly restoring HP & EP for gold (currently `55%` Max HP & EP for `15%` of current gold, `min 5G` — final/upgradeable formula `[Open]`).
  5. **Weapon Special 1 (`W1`)** & **6. Weapon Special 2 (`W2`)** — larger center-right circles with cast/cooldown bar + ability label below (`Piercing Shot` + `Shot` when using a bow).
  7. **Divine Rescue / Rescue Strike** *(artifact-unlocked)* — Castle Fight panic starburst: spends **`1 Grace`** (once per stretch) to wipe all on-screen PvE enemies while leaving loot intact.
- **Resource strip:** Gold coin + count (left), cast/cooldown bar (center), Grace feather + count (right).
- **Bottom character bar:**
  - **Level badge (`#lvl-box`, left):** Opens non-pausing 4-stat level-up picker if `UnspentSP > 0` or full hierarchical Stats sheet if `0`. When `UnspentSP > 0`, pulses a golden `+` for `15s` then settles into a shimmering golden outline with rising particles.
  - **Center bars:** Bot name + Green HP & Blue EP bars with independent dynamic dividers (HP `2→10` up to `1,000 HP`; EP offset `-1`, `1→9` up to `500 EP` so ticks never align) + `10`-segment XP bar.
  - **Bag button (right):** `I` / `Tab`, showing `used/200` (or `CLOSE ×` when Inventory is open).
- **Toasts & mobile screen:** Info toasts (buffs, unlocks, trader quips, camp actions) use translucent cards with `28×28` sprites and lift above open camp popups; ground/chest pickups show **sprite-only** `34×34` toasts (no text). Mobile touch defaults to fullscreen and holds `navigator.wakeLock` while visible.

---

## Death, Artifacts, Grace & Audio

- **HUD Artifact unlocks & Grace items:** A new Bot starts with **`0 Grace`** and empty HUD slots for `Gold Shots`, `Golden Potion`, and `Divine Rescue`. Both HUD Artifacts (`Gold Shots Relic`, `Golden Flask`, `Divine Rescue Seal`) and stackable `Grace Feather` items enter the bag first: tapping an artifact permanently unlocks its HUD slot for that Bot with a tutorial popup (duplicates stay in bag to sell to the Trader), and tapping a `Grace Feather` consumes `1` to add `+1 Grace` on the HUD.
- **Grace revival vs permadeath:** **`1 Grace = 1 extra life`**. At `0 HP` with `Grace ≥ 1`, consumes `1 Grace` and revives with crimson-red VFX, a downward-drifting animated Grace feather sprite, and resurrection SFX (`[Open]` revival HP & position). At `0 HP` with `0 Grace`, dramatic death SFX plays, the Bot is permanently deleted, and **Bot Lost** offers **Start New Bot** (`[Open]` cross-Bot inheritance/stash).
- **Level-up presentation:** Staggered volumetric 3D divine light pillars (`3×` tighter, `33%` softer, soft top alpha feathering) strike once per level gained; angelic `"ahhhh"` choir + subtle (`-66%`) fanfare play once per level-up, with soft rumbling thunder per pillar.
- **Audio direction (`game/experiment/audio.ts`):**
  - **RPG SFX:** `-36%` softer combat/hit/NPC SFX (two `-20%` passes); audible proximity campfire crackle; spoken English Goblin Trader quips; Soulshot Gold Shots, Golden Potion, Rescue Strike thunder, fire ignition, coins, chests, equip/combine/level chimes, UI clicks.
  - **Ambience-first & occasional music:** Continuous day breeze/birdsong, night crickets/wind, rain/storm loops, and proximity fire crackle; soft medieval lute/flute/strings cues play only occasionally (fading out on permadeath, resuming on new run).
  - **Strict Web Audio lifecycle:** Uses Web Audio API exclusively (no `HTMLAudioElement` background media session) and suspends/silences immediately on app switch, blur, screen lock/dim, or tab close.

---

## Visual, Build & Baseline Smoke Test Summary

- **Visual identity:** Semi-realistic warm HD pixel art, top-down front 3/4 view, blank-headed humans sharing one `64px` (`96×96` cell) 8-dir body/rig (`e4c8a309-ec5d-464e-a370-4436361e1f7d`). Prompt rules, canvas sizes, and scenery placement rules live in [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md).
- **Engine & deploys:** Babylon.js WebGL 2 (`game/experiment/`; retired Phaser dependency & files removed). `npm run phone` serves LAN port `4173` (close `npm run dev` first). Pushing `main` deploys `/` (`https://orbital-spider.github.io/botrun-2d/`) and `/library/`. See [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/MAP_EDITOR.md](docs/MAP_EDITOR.md).
- **Baseline playable smoke test:** Lobby → `Run` → encounter → intervene → earn wearable gear → equip at camp → verify sprite alignment while running/attacking (gloves expose alignment best) → test both `0 HP` outcomes (`Grace ≥ 1` revival vs `0 Grace` permadeath).

---

## Open Questions & Deferred Ideas

- **Open (`[Open]`):** Exact loot/chest odds & pickup behavior; gold values/sinks; Golden Potion cost/restore formula; star stat step sizes & parent/child scaling factors; bow `1★–3★` final names; campfire burn-time tuning; Grace revival HP & location; cross-character stash/inheritance; how enchants are applied (enchant particles are confirmed art direction); production camera size; PixelLab recolor/4-dir cost fallbacks.
- **Deferred / Not Current Design (`[Deferred]`):** `5★` gear combine (capped at `3★` now); Mid-grade **Leather** (`0★–3★`) and High-grade **Metal** (`0★–3★`) armor (awaited until post-phone-playtest); **Skeletons** (modular armor); dressed `1H Weapon Swing` & `Bow Shoot` human animations; sprite normal maps; timed rounds, ranked PvP, fixed arenas, node maps, and cross-weapon-type fusion.

---

## Current Work

**MMO architecture, stability & mobile VRAM optimization pass built (`2026-12-10`), plus bows/crafting/Chicken awaiting phone playtest.**
- **Shipped (`2026-12-10` bug fixes & bag/shop tuning):** Slot-based `Bag` (`bag.ts`) with UID-locked live drag & full-bag (`200/200`) ground spill; weighted Trader shop stars (`52/30/14/4%` + `LCK`); fixes for dual-wield combine, `Piercing Shot` draw/release, bow kiting near crest, weapon-special crits, Gold Shots auto-off, cold-camp aggro, and pause/reset state leaks.
- **Shipped (`2026-12-10` MMO architecture & mobile VRAM):** Pure `data/{loot,items,creatures,strings}.ts` registries; split 6.4k-line `main.ts` into `{state,vfx,spawner,camp,combat,hud,main}.ts`; `ActorSheetPool` (`≤6` NPC human sheets), `BUCKET_Z = 512` spatial buckets, cached drop materials, pooled combat particles, scratch-canvas terrain/atlas GPU upload, pre-baked thunder, transient music PCM decode, and Phaser removal.
- **Art status:** Finalized PixelLab art is in for `Feather`, `Scrambled Eggs`, `Arrow` (`0★/1★/3★` icons and `craft/arrow-long-0..3.png`), `hud/craft.png`, `craft/workbench.png`, and `mobs/chicken.png`. Still using script-drawn placeholders: `loot-raw-chicken.png`, `loot-egg.png`, and `weapon-bow-1..3.png`; dressed `Bow Shoot` human animation is a later art slice.
- **Next:** Phone playtest of modularized loop, bows/kiting, workbench crafting, full-bag ground spill, and chickens; re-roll `Egg` icon when PixelLab generations allow (~`2.5` left until `2027-01-03`).
- **Later:** Expand new MMO content directly through `data/{creatures,items,loot,strings}.ts`, and invest PixelLab generations into Mid-grade **Leather** (`0★–3★`) and High-grade **Metal** (`0★–3★`) armor sets after phone loop validation.
