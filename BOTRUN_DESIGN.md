# Botrun 2D — Core Design Spine

Owner's latest decisions override older notes. Untagged rules are **confirmed current design**; unconfirmed items are tagged `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`.

> **LLM Chunk & Scaling Rule:** Keep every doc under **`32 KB` and `500 lines`** (target `12–24 KB`, max `500 chars/line`) so it fits in one `read_file` chunk (`46,080 B` / `800 lines`) with high-recall attention. State each rule in **one** doc only. When any section or MMO catalog (items, mobs, skills, crafting, zones, music/SFX, lore) exceeds ~80–100 lines or this file nears `28 KB`, split it into `docs/<TOPIC>.md` and register it below.

## Document Router (Read on Demand)

| Document | Scope | When to read |
| :--- | :--- | :--- |
| `BOTRUN_DESIGN.md` *(this file)* | Core loop, mechanics, stats, combat, camp, UI/HUD, audio, open questions, `Current work` | Always read first before planning or changing gameplay, progression, or UI |
| [docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) | **Active 7-slice execution checklist** (`[ ]`/`[x]` state, 8 continuity guardrails, one-slice-at-a-time protocol) | **Always read when asked to "do the great plan" or "next slice"** — build 1 slice, mark `[x]`, and stop for evaluation |
| [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md) | Seamless 3-chunk procedural road, biomes, Crossroads, `EPB` progression, shared 4-stat NPCs & specials, `0★–3★` corpse chests, `150`-mob horde caps | When working on terrain/road gen, biomes, Crossroads, `EPB` spawning, NPC abilities, corpse chests, or horde batching |
| [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md) | Creature & NPC drop table, `0★–3★` Cloth & weapons catalog, 70% scrap matrix, chests, recipes | When adding or tuning mobs, items, loot odds, scraps, gear tiers, buffs, or recipes |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module layout, Babylon.js camera/lighting/shadow/batching invariants, dev server, handoff | Before modifying TypeScript code, shaders, rendering, or builds |
| [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md) | Visual style, `/library/` style markers, 5–6 clip human animation budget, scenery & camps | Before packing art, equipment sheets, or editing map scenery |
| [docs/PIXELLAB_PROMPTING.md](docs/PIXELLAB_PROMPTING.md) | PixelLab prompt formula, medieval material translation (incl. Magitech), `0★–3★` cues, per-asset canvas specs | Always read before writing any PixelLab prompt or generating art |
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
- **Seamless procedural road, Crossroads & `EPB` PvE progression *(next-up overhaul; full rules in [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md); live build loops 3-chunk `640×10,944` Meadow→Forest stretches)*:**
  - **Endless world:** Rolling `3 × 640×2048` chunk treadmill (Wang/autotile + spline road + set-piece stamps, silent `Z` rebase), crossfaded biomes (Meadow, Forest, future Desert/Snow/Undead with `≤2` Scenery Atlases), Seeded Director + Weird Event Deck, and **AFK-safe Crossroads** (auto-follows Main Road if untouched).
  - **Unified 4-stat `EPB` mobs & weapon specials:** Distance-scaled `EPB` drives `Count`, `Level` (shared `stats.ts` `PWR/SPD/ENR/LCK` + **Lucky Treasure Mobs**), and `Gear` (Shop kits + **`~0.6s`-telegraphed higher-EP NPC weapon specials** for humanoids; `0★–3★` mutations for beasts).
  - **Corpse Chests vs Animal Material Packs:** Armed kills drop **`0★–3★` Chests** (by gear value) while wildlife kills drop **`0★–3★` Material Packs** holding that creature's actual drops (e.g., Chicken → `Feathers`/`Egg`), picked up `50%` randomly by the Bot or via `Swipe/Tap` switch and **opened inside Inventory**.
  - **Horde ceiling `[Experiment]`:** Up to `150` on-screen mobs + `500–600` pooled projectiles via `SpriteBatch`es, adaptive `ActorSheetPool` dressing (unique random outfits early → batched squad templates + unique Leaders late), and VFX/text/shadow/SFX throttling.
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
- **Combat feedback & Parry Counter QTE *(Parry queued next)*:** Melee swings render a white swoosh arc + SFX; hits spawn `3×` `600`-weight 3D arcing damage numbers (`N!`, spark particles, and subtle micro-shake on crits — never a text toast).
  - **Parry (`ParryChance` ≠ `BlockChance`):** Weapon-on-weapon Parry deflects a melee blow and pops a thumb-reachable `~1s` **`COUNTER!`** QTE button above `#hud-lower` (`~3s` horde CD) for a free instant `100%` Critical riposte.

---

## Camp, Fire, Cooking & Crafting

- **Camp rest, camp-only equipping & camp-only eating/drinking:** While resting at camp, ground taps freely walk the Bot around camp without ending rest; run resumes only via **Continue Run** or walking far from the fire. Opening Inventory at a lit camp auto-enters Camp Rest; opening Inventory at a cold camp pauses the Bot in place. **Equipping gear (`Play` mode) and eating/drinking Food & Drinks are camp-only** (lit or cold camp both count; 3-of-a-kind **Combine** works anywhere).
- **Campfire burn states & lighting:** Roadside camps spawn with lit fires (`45–240s` burn, ≥1 lit and ≥1 cold per stretch) or cold pits. Rest and cooking require a lit fire. Cold pits light using **1–3 Firewood** (more wood = longer burn; from drops, chests, Trader) + **5 Kindling of any type** (`Dry Grass`, `Battle Scraps`, or `Wood Scraps` — consumes selected/least-owned first and spills across kindling types; weapons/armor never burn; stoking lit fires is not used).
- **Shared camp UI styling:** Action buttons (`Rest / Continue`, `Cook`, `Light Fire`, `Craft`, `Trade`) and popups (`Cook`, `Light Fire`, `Craft`) render centered below the Bot and strictly above `#hud-lower` (`--hud-bottom`), using `70%` black (`rgba(0, 0, 0, 0.7)`) translucent panels, neutral `#6b5a42` borders (no green/orange outlines), compact `44×48` slots, pixel-art sprites, and outside-meadow tap-to-close.
- **Campfire cooking:**
  - `Cook` hides when holding no raw cookable food. When ready to cook at a lit fire while not yet resting (`!atCamp`), **only `Cook` appears (`Rest` hides)** and opening `Cook` auto-enters Camp Rest.
  - Cooks `1` piece at a time on a tall `54px` interactive heat gauge (inline header result; auto-closes when raw food runs out).
  - Outcomes: **Burned** (destroyed) or `4` star tiers with distinct SFX and rising HP restore (`0★ Lukewarm` wide forgiving zone, `1★ Charred`, `2★ Savory`, `3★ Golden Feast` tight center).
- **Camp crafting & workbench mini-game (`game/experiment/crafting.ts`):**
  - **Access & batch UI:** Available at **any camp (no lit fire needed)** via `Craft` button; pauses the Bot like cooking. Shows data-driven `RECIPES` (see [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md)), `owned/needed` slots, a scrap picker previewing output star, batch buttons (`5×` / `10×` / `20×` = `1 / 2 / 4` units), and `CRAFT`.
  - **Workbench timing:** After a `3-2-1-GO!` (`2.1s`) countdown over the horizontal item sprite, `54px` closing-ring (`1.68s / 1.6s / 1.5s`, `0.15s` late grace) tap marks spawn on item parts (tip, shaft, fletching) without spatial overlap (`≥20%` width apart): **Perfect** (on close), **Good** (early), **Miss** (too early/expired), with part VFX + SFX.
  - **Difficulty, bonus yield & Masterwork arrows *(updating next)*:** Tip material sets the arrow's star (`0★` Wood `3` marks, `1★` Stone `4`, `2★` Metal `5`, `3★` Bronze `6`; live build still runs Wood/Rusty/Metal `+1★` on Perfect). Doing well (`0 Miss`) yields **extra bonus arrows**, while **all Perfect** crafts same-star **Masterwork** arrows (highlighted name color + extra flat damage, without raising star level).

---

## Stats, Progression & Loot Rules

### 4-Stat Parent/Child System (`game/experiment/stats.ts`)

Leveling grants **`+3 SP`** (`UnspentSP`), allocatable only to `PWR`, `SPD`, `ENR`, or `LCK` (`Level` is unmodified).
- **Parent:** `(Base + AddMods) * (1 + MultBonus)` *(in `StatModifiers.mult`, `0.10` = `+10%`)*
- **Child:** `(Base + ParentCurrent * ScalingFactor + AddMods) * (1 + MultBonus)` *(exact scaling factors & costs `[Open]` for tuning)*

| Parent (Color) | Live Derived Child Stats | Expanded Children *(queued in Great Plan Slice 5)* | Notes |
| :--- | :--- | :--- | :--- |
| `Level` *(auto)* | `Accuracy`, `AttackEPcost` | `CCchance` | Scales passively with character level |
| `Power` (`PWR`, Red) | `DamageAmp`, `EPcostMult`, `CritChance` | `PierceCount`, `CCduration`, `EfctChance`, `CCbreak` | `EPcostMult` scales `>1 PWR`; dual-wield `+5%` Crit; `CCbreak` shortens incoming CC |
| `Speed` (`SPD`, Blue) | `DodgeChance`, `BlockChance`, `MoveSpeed`, `AttackSpeed` | `CastSpeed` | Modest reflex `Block` from `SPD` (main `Block` from Shields/Abilities); `CastSpeed` hastens bow draw & casts |
| `Energy` (`ENR`, Green) | `MaxHP`, `MaxEP`, `HPregen`, `EPregen` | `EfctDuration`, `AbilityRegen` | Sustains vitals, DoT/effect fuel duration, and `W1`/`W2` cooldown recovery (`AbilityRegen`) |
| `Luck` (`LCK`, Yellow) | `DropRateMult`, `RareFindMult` *(+ slight `Crit` & `Dodge`)* | *(+ slight `EfctChance` & `CCchance` nudges)* | Scales drop/chest/relic/Grace odds, intact bandit gear (`30%→55%`), and lucky combat procs |
| *Childless combat* | `CritDmgMult`, `BlockDmgRdct`, `MinBasicAtkDmg`, `MaxBasicAtkDmg` | `ParryChance` *(separate from `BlockChance`)* | Modified by weapons, shields, and buffs; **Parry** triggers `COUNTER!` QTE |

### Core Loot & Equipment Laws

Full creature stats/drops, `0★–3★` Cloth names, weapon/arrow tiers, scrap mappings, and recipes live in [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md). Core invariants:
- **Visible modular equipment:** Each worn piece renders independently over the boxer-clad Bot (`10` slots, offscreen composited per human). **No physical/magical resists and no durability** — armor adds HP, EP, and Stat bonuses only.
- **3-of-a-kind star combine (`0★–3★`, `5★` `[Deferred]`):** `3` matching gear copies at the same star (bag + equipped) combine into `1` next-star piece, upgrading stats (`[Open]` step sizes), `32×32` icon, and worn sprite (`0★` partial → `3★` thick padded). Arrows do **not** combine.
- **70% Bandit gear destruction:** Defeated Bandits destroy `70%` of worn gear into material/condition-matched scraps (`Battle`, `Wood`, `Rusty Metal`, `Metal`, `Leather`) at base Luck (`30%` intact base → `55%` cap with `LCK`).
- **Gold, `0★–3★` corpse chests & material packs:** Live build drops Gold from Bandits, Bears, and Toadstools (expanded to Treasure Mobs & `EPB` packs next). Next-up overhaul puts armed-enemy drops in **`0★–3★` Chests** and animal drops in **`0★–3★` Material Packs** (holding that animal's exact drops, e.g., Chicken `Feathers`/`Egg`), picked up `50%` randomly by the Bot or via `Swipe/Tap` switch to **open in Inventory**.
- **Goblin Trader & Pack Mule:** Spawns randomly at camps (`5–20m` stay), travels mostly off-road with occasional road crossings, plays spoken English quips, and gates Shop/Sell access by proximity.

---

## Inventory, Trader & Gameplay HUD

### Left-Docked Portrait Inventory (`game/experiment/inventory.ts`)

- **Live non-pausing layout:** Docks left (`min(304px, calc(100% - 76px))` wide down to `#hud-lower`) in `70%` black (`rgba(0, 0, 0, 0.7)`), keeping the right meadow, lower HUD, and auto-run/combat live, while rendering **on top of `#top-left` distance/FPS/buffs** (`#top-left` sits behind open Inventory/Equipment UI — queued next). Bottom-right HUD Bag button switches to `CLOSE ×` (tapping open right meadow also closes).
- **Camp paperdoll vs Run bag-only:** At camp (`Play` mode, or anytime in `Dev`), top area displays `[Left equip col 42px]` – `[Center panel: Bot Lv. N + exact 2×64 live Bot preview + color-coded 2×2 PWR/SPD/ENR/LCK grid with tap-to-inspect derived stats]` – `[Right equip col 42px]` (SP spends exclusively via HUD `#lvl-box`). Outside camp (`Play` mode), shows **Bag only**.
- **Folder tabs & `200`-slot adaptive grid:** `4` tall (`42px`) connected folder tabs (`All`, `Armor`, `Weapons`, `Misc`; active tab merges into grid background; combinable dots) above a `5-column` `1:1` square `200`-slot scrollable grid (extensible later; shows max fitting whole rows at Camp — resizing cleanly for Sell Area — and `1–3` exact filled rows while running, scrolling above `3`; no separate Bag header/tip bar).
- **Auto-sort, stacking & borders:**
  - Auto-sorts by type: Relics/Grace → Chests → Weapons *(+ Arrows in `Weapons` tab)* → Armor → Food/Drinks → Firewood/Kindling → Other Loot.
  - Non-equipment stacks by ID (`×N` badge; tap uses/opens `1`; drag-to-sell sells full stack); gear stays `1`-per-slot at native `32×32` with immutable slot `uid`s.
  - **Full-bag (`200/200`) overflow:** Excess chest rewards, crafted arrows, cooked food, and unequipped `W2` off-hands spill onto the ground at the Bot's feet (`1.5s` pickup-settle guard); uncollectable ground items are skipped by auto-loot (`"Bag is full"` walk-over toast) so `Play` auto-run never stalls.
  - Regular gear uses neutral dark borders (glowing outlines reserved for HUD Relics, Grace, unopened Chests, enchanted gear, and green combinables). Consumables display **bright soft interior gradients by type** *(updating next)*: **Emerald Green** (Cooked HP Food), **Warm Amber-Red** (Raw Uncooked Food), **Mana Sky-Blue** (EP Drinks), **Arcane Purple** (`10m` Buffs).
- **Combine, inspect & drag gestures:**
  - Vertical swipe scrolls; horizontal drag grabs an item to **drag-to-drop** onto the right meadow (with a `10m` / `600s` pickup-ignore guard so intentional drops stay left alone) or sell.
  - **Hold** any item (Bag, Equipped, Shop) to open an upper-viewport (above-thumb) RPG info card (stats, stars, skill, effects, gold value).
  - **Tap-to-combine (`0★–3★`):** All armor, bows, and **all 1H melee weapons** *(full `0★–3★` chains & multi-set `3×` highlighting queued next)* highlight green with floating sparkles when `≥3` matching copies exist — tapping any combines immediately with forge VFX + escalating chime SFX.
- **Goblin Trader Shop, Sell Area & Batch Auto-Sell `[Experiment]`:** Shop & Sell Area unlock near the Goblin Trader (`Trade` opens Inventory; drag items to yellow **Sell Area** or pull down the `3×2` **Shop drawer** rolling `52/30/14/4%` `0★–3★` gear + `LCK`, `10G` `REFRESH`). Next-up `[Experiment]`: **`Mark for Sale`** Bag toggle lets players group-tag items while running and **auto-sells** them on meeting the Trader (isolated for easy revert).

### Gameplay HUD (`BR_gameplay_UI_5_Concept.png` Proportions)

- **Upper-left (`#top-left`):** Distance, compact FPS readout, and buff icons with duration bars + countdown labels below (`10m`..`1m`, then `59s`..`1s`). Consumable buffs last **`10m` (`600s`, refresh on reuse)**; combat procs stay short (`Flurry Stab` `3s` Haste, Grace `2.5s` invuln). **Long-press** any buff icon for a non-pausing info popup.
- **Upper-right stack:** `MENU` (`Mode: Play/Dev`, `Load 3★ Test Gear` in Dev, integer-scale `Res W×H`, `Full screen`, `Time`, `Fog`, `Weather`, `Audio`), `SOUND/MUTED`, and `PAUSE/PLAY` (`P`, ducks audio to `15%`).
- **Lower HUD — 7-Button Action Row (left → right):**
  1. **Gold Shots** *(artifact-unlocked; empty until used from bag)* — Lineage 2 Soulshot toggle for **`2×` damage** (melee & bow), weapon glow-up + starburst VFX/SFX. Costs **`1G/hit` at `Lv. 1–5`, `+1G` every `5` levels** (`1 + floor((Level - 1) / 5)` G — updating next; live build charges `1 + Level` G).
  2. **Food Slot** & **3. Drink Slot** — WoW-style square auto-slots loading highest-HP food and highest-EP drink in bag (`★` + `×N`); **hidden outside Camp** *(updating next; live build dims them)* and shown/usable **at Camp only**, leaving Golden Potion as mid-run combat recovery.
  4. **Golden Potion** *(artifact-unlocked)* — cyan-elixir emergency flask restoring flat HP & EP for a **steep flat Gold use-cost** *(replacing live `15%` wallet tax next)*; **Goblin Trader** sells separate **Restore Amount** and **Use-Cost** flask upgrades with strict minimum-cost & price-escalation guardrails so it stays an expensive emergency heal.
  5. **Weapon Special 1 (`W1`)** & **6. Weapon Special 2 (`W2`)** — larger center-right circles (`Piercing Shot` + `Shot` when using a bow), paired below with **two dedicated per-ability bars** *(updating next)*: **Top Bar = `W1` cast/cooldown bar + `W1` ability name**, **Bottom Bar = `W2` cast/cooldown bar + `W2` ability name**.
  7. **Divine Rescue / Rescue Strike** *(artifact-unlocked)* — Castle Fight panic starburst: spends **`1 Grace` per cast** to wipe all on-screen PvE enemies while leaving loot intact (**no per-stretch cap** — castable anytime `Grace ≥ 1`, even with `0` enemies on screen; updating next from live once-per-stretch gate).
- **Resource strip:** Gold coin + **centered** gold count in background pill (left, steady width whether Food/Drink above are shown or hidden), dual `W1`/`W2` ability cast/name bars (center), Grace feather + count (right).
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

- **Open (`[Open]`):** Exact `EPB` distance curve & mutation table tuning; exact Golden Flask Trader upgrade prices & minimum sip-cost guardrail numbers; exact loot/chest odds & pack gold consolidation math; star stat step sizes & parent/child scaling factors; bow `1★–3★` final names; campfire burn-time tuning; Grace revival HP & location; cross-character stash/inheritance; how enchants are applied; production camera size; PixelLab recolor/4-dir cost fallbacks.
- **Deferred / Not Current Design (`[Deferred]`):** `5★` gear combine (capped at `3★` now); Mid-grade **Leather** (`0★–3★`) and High-grade **Metal** (`0★–3★`) armor + **Skeletons** & new biome art (gated on PixelLab quota renewal); dressed `1H Weapon Swing` & `Bow Shoot` human animations; sprite normal maps; timed rounds, ranked PvP, fixed arenas, node maps, and cross-weapon-type fusion.

---

## Current Work

**MMO architecture & mobile VRAM pass built (`2026-12-10`); bows/crafting/Chicken awaiting phone playtest; Seamless Procedural Road + `EPB` Horde Progression planned next.**
- **Shipped (`2026-12-10`, details in [docs/BUILD_LOG.md](docs/BUILD_LOG.md)):** Camp-only eating & drinking (HUD Food/Drink slots stay visible & disabled while running); UID `Bag` (`bag.ts`) + ground-spill overflow; weighted shop stars (`52/30/14/4%` + `LCK`); modularized `{state,vfx,spawner,camp,combat,hud,main}.ts` + pure `data/*` registries; `ActorSheetPool` (`≤6`); `BUCKET_Z = 512`; and mobile VRAM/audio optimizations.
- **Art status:** Finalized PixelLab art is in for `Feather`, `Scrambled Eggs`, `Arrow` (`0★/1★/3★` icons and `craft/arrow-long-0..3.png`), `hud/craft.png`, `craft/workbench.png`, and `mobs/chicken.png`. Still using script-drawn placeholders: `loot-raw-chicken.png`, `loot-egg.png`, and `weapon-bow-1..3.png`; dressed `Bow Shoot` human animation is a later art slice.
- **Next:** Execute [docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) **one slice at a time** (pausing after each slice for owner evaluation): `Slice 1` HUD/combines/economy/auto-sell → `Slice 2` Gathering & Woodcutting → `Slice 3` `0★–3★` Chests, Animal Packs & Masterwork arrows → `Slice 4` Horde engine → `Slice 5` Expanded 4-stat/CC/Parry + `EPB` → `Slice 6` 3-chunk Road & Crossroads → `Slice 7` Biomes, Skeletons & Ore Mining.
