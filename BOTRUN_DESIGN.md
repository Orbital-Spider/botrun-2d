# Botrun 2D — Core Design Spine

Owner's latest decisions override older notes. Untagged rules are **confirmed current design**; unconfirmed items are tagged `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`.

> **LLM Chunk & Scaling Rule:** Keep every doc under **`32 KB` and `500 lines`** (target `12–24 KB`, max `500 chars/line`) so it fits in one `read_file` chunk (`46,080 B` / `800 lines`) with high-recall attention. State each rule in **one** doc only. When any section or MMO catalog (items, mobs, skills, crafting, zones, music/SFX, lore) exceeds ~80–100 lines or this file nears `28 KB`, split it into `docs/<TOPIC>.md` and register it below.

## Document Router (Read on Demand)

| Document | Scope | When to read |
| :--- | :--- | :--- |
| `BOTRUN_DESIGN.md` *(this file)* | Core loop, mechanics, stats, combat, camp, UI/HUD, audio, open questions, `Current work` | Always read first before planning or changing gameplay, progression, or UI |
| [docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) | **Active 8-slice execution checklist** (`[ ]`/`[x]` state, 9 continuity guardrails, one-slice-at-a-time protocol) | **Always read when asked to "do the great plan" or "next slice"** — build 1 slice, mark `[x]`, and stop for evaluation |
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
  - **`Play` (default):** Endless northbound auto-run and auto-combat via unified canvas router (`< 16px` short tap = container pickup in `Both/Tap`, else target-lock or ground-steer; `≥ 12px` drag = Loot Swipe in `Both/Swipe` keeping Bow draw). Out of combat, **sparse gather pop-ups** (`≤ 3` nearby: yellow/dry grass tufts, firewood, `32×32` small stones, plus trees **only when owning an axe** opening `#chop-pop` rhythmic timed swipe-and-hold woodcutting) spawn automatically to single-tap.
  - **`Play` starter loadout:** `Lv. 1`, naked (boxers) & **unarmed**; bag holds `1× Wooden Chest (0★)` and minimal fire-lighting fuel (`1× Firewood`, `5× Dry Grass`); `25G`, `0 Grace`, and all 3 HUD artifact slots empty.
  - **`Dev`:** Direct tap-to-move, unrestricted equipping anywhere, and `MENU → Load 3★ Test Gear` (`3★` Cloth set, dual weapons, combinable `0★–2★` sets, Bows + arrows, bulk crafting mats, Lantern + Lard, `15` Gold Shots, sample loot, unlocked Flask/Rescue, `120G`, `3 Grace`).
- **Jog vs Sprint pacing:** Out of combat, the Bot and all NPCs/wildlife travel at **Jog** (`60%` of sprint: Bot base `55 px/s` jog vs `92 px/s` sprint). Entering aggro/engage range shifts both the Bot and aggroing NPCs into **Sprint** (matching clip speed and footstep cadence). `SPD` scales Jog and Sprint proportionally.
- **Seamless procedural road, Crossroads & `EPB` PvE progression *(live; full rules in [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md))*:**
  - **Endless world & stamps:** Rolling `3 × 1280×2048` (`2×`-wide, road width unchanged) ring (2D world-UV dirt + `C1` road + camp turnouts + procedural & `?editor` stamps/chunks, silent `Z` rebase), fresh per-Bot road from `Ch. 0`, `Grasslands → Forest → Randomized`, Weird Deck, and **`2/3`-way Crossroads** (`15s` Dark Souls reveal → `~27.5s` location music).
  - **Grounded mobs, recolor mutations & humanoid gear:** Same-looking creatures keep fixed species strength (`±` natural variance, no invisible distance-level scaling); road difficulty ramps **`2–3×` slower** via species mix, pack `Count`, visually recolored **Mutations** (with overhead mutation text over the HP bar), and humanoids scaling via better gear + `ENR`/EP specials.
  - **Corpse Chests vs Animal Loot Bags:** Armed kills drop **`0★–3★` Chests** (by gear value) while wildlife drops **`0★–3★` Loot Bags** (`LOOT` tag in Bag) holding creature drops, glowing on the ground (pulsing bubble aura + chime/VFX), auto-grabbed `50%` by idle Bot or `100%` via `Swipe/Tap`, and **opened in Inventory**.
  - **Horde ceiling `[Experiment]`:** Up to `150` on-screen mobs + `500–600` pooled projectiles via `SpriteBatch`es, adaptive `ActorSheetPool` dressing (unique random outfits early → batched squad templates + unique Leaders late), and VFX/text/shadow/SFX throttling.
- **Time, 3D fog & cozy weather:**
  - Continuous `10m` cycle: `4m Day` → `1m orange Golden Hour Dusk` → `4m moonlit Night` (with dry-night fireflies) → `1m blue Dawn`.
  - World-anchored 3D mist (`Fog: Off / Low / Mid [default] / High`) is carved dynamically by lit campfires and bright VFX; clear sunny days stay fog-free, while cool blue-white daytime mist rolls in only on Cloudy/Rain/Storm days.
  - Organic 5-state weather (`Auto / Clear / Cloudy / Drizzle / Rain / Storm`) crossfades 3D rain streaks, ground puddle splashes, lightning flashes + delayed stereo thunder, and rain/wind ambience.

---

## Combat, Weapons & Bows

- **Classless auto-combat & 2H-only basic AoE:** Weapons and armor mix freely. Basic attacks are **single-target by default** (unarmed, 1H weapons, and 2H Bows); **only 2H melee weapons** (e.g., `Trident` / `Pitchfork`) cleave regular attacks in an AoE, while 1H weapons and Bows can pair single-target basic attacks with AoE or piercing abilities.
- **Dual-wield, 2H Melee & active weapon specials (`W1` / `W2`):**
  - Equipped 1H/2H melee weapons stamp via hilt/haft hand-socket placeholders (`+5%` `CritChance` while dual-wielding; 2H melee like `Trident` locks `weapon2`, leaves `W2` blank, and cleaves regular swings in AoE), while **2H Bows are gripped by their middle riser** across all 8 directions (curved belly facing outward); **3D Floating Weapon Cards** (Slice 7, preserving middle-riser bow grip across all 8 dirs) are the confirmed next weapon-visual upgrade.
  - Unlock thumb-reachable skills (`Crushing Blow`, `Flurry Stab`, `Whirlwind Cleave`, `Piercing Shot`; `Power Strike` VFX is built and reserved) costing **3× higher EP** (`42–60 EP` base, scaled by `EPcostMult`), making EP gear, `Fresh Milk`, and `Golden Potion` build-defining.
- **Skill targeting & input rules:** Tapping `W1`/`W2` (or bow `Shot`) fires immediately if the target is in range, or locks the nearest **on-screen** enemy and sprints in to cast on arrival (`"No target"` toast only when no enemy is on screen). Taps within the final `0.05s` of cooldown fire cleanly; arriving short on EP cancels with a `Need N EP` toast; tooltips show Power-adjusted EP cost.
- **Two-handed Bows:**
  - **Equip & HUD slots:** Equipping a bow empties and locks `weapon2`; equipping any 1H weapon removes the bow. Bow regular attacks (`Shot`, `W2`, `122px`, loaded arrow stack `icon` / `★` / `×N`) are **single-target** (never AoE), while `W1` holds piercing/AoE bow skills like `Piercing Shot` (`155px` line hitting every enemy along its path). The Bot auto-shoots in combat; tapping `Shot` fires via skill targeting.
  - **Stop-to-shoot cycle:** Both `Shot` and `Piercing Shot` run `stop → aim → draw → release → recover` (`0★` base: aim `0.25s`, draw `0.45s`, recover `0.2s`, plus `0.75s` inter-shot pause; higher stars shorten aim/draw and `SPD`/Haste scales all timings), showing a thin brown shot bar under the Bot. EP/cooldown/arrow spend on release; steering away cancels free, and if the target slips out of range mid-draw, Bot steps closer (`0.6×` speed) while holding draw.
  - **Play-mode kiting, provocation & loot priority:** Ranged hits provoke targets for `8s`. When a hostile mob is within `110px` and Bot isn't mid-draw, Bot finishes release and retreats one committed `95px` along the road (max `1.4s`) once per shot; a threat within `80px` during `aim` cancels aim to retreat first. Bow loot-pickup radius widens (`230px` vs `54px`), and in `Play` mode Bot loots nearby drops before firing on unprovoked passive wildlife.
  - **Arrows (`0★–3★`) & melee fallback:** Every shot (`Piercing Shot` included) spends `1` arrow, highest star first, adding flat damage (`+2 / +4 / +7 / +10` for `0★–3★`). Arrows fly as pooled projectiles and benefit from `Gold Shots`. With `0` arrows, `Shot` greys out, `Piercing Shot` disables, and Bot melee-bashes with the bow for weak damage. Arrows stack, sort after weapons in `Weapons` tab, and never 3-of-a-kind combine.
- **Combat feedback & Parry Counter QTE:** Melee swings render a white swoosh arc + SFX; hits spawn `3×` `600`-weight 3D arcing damage numbers (`N!`, spark particles, and subtle micro-shake on crits — never a text toast).
  - **Parry (`ParryChance` ≠ `BlockChance`):** Melee-weapon Parry starts rare (`1.5%` at `Lv. 1 / SPD 1`) and scales **primarily with `SPD` (`+0.45%/SPD`) and secondarily with `Level` (`+0.15%/Lv`)**, deflecting a melee blow (`0` dmg) and popping a **circular** `~1.05s` **`COUNTER`** radial-ring QTE button above `#hud-lower` (`KeyC`, `6.5s` horde CD) for a free `100%` Critical riposte.

---

## Camp, Fire, Cooking & Crafting

- **Camp rest, contested camps & off-road placement:** Entering a **clear** camp's visual area triggers **Camp Rest** right at its outer edge; while resting, tap anywhere (including the road) to walk freely, and **auto-run resumes automatically once you leave the camp radius** (no `Rest/Continue` button). Camps are sparse (`~1` per `2–3` chunks, `3×` rarer), pushed off-road so the Bot never auto-runs into one, with occasional **hidden off-road camps**. **Contested camps** block Camp Rest & `#camp-actions` until cleared. Opening Bag/Craft at camp auto-rests. **Equipping (`Play`) and eating/drinking are camp-only** (**Combine** works anywhere).
- **Campfire burn states & lighting:** Camps spawn lit (`45–240s`, ≥1 lit & ≥1 cold per stretch) or cold. **Cooking** needs a lit fire; Camp Rest grants modest regen (`1.25×` unlit, `1.45×` lit) so **Food & Drink** do the heavy lifting. Cold pits light via `Light Fire` (`1–3 Firewood` + `5 Kindling` of `Dry Grass`, `Battle Scraps`, or `Wood Scraps`; gear never burns).
- **Shared camp utility buttons:** `#camp-actions` shows large (`~56px`, `32×32` icons) utility buttons (`Equip`, `Cook`, `Light Fire`, `Craft`, `Trade`) in **stable positions**, stacking as a **normal pyramid** (wider base of max `3` buttons/row, never inverted). When `Trade` is visible near the Goblin Trader, hide `Equip` (`Trade` wins). Popups share `70%` black, `#6b5a42` borders, and `44×48` slots.
- **Improvised Lantern (`60G` Trader / rare loot):** Sits in Bag (warm gold radial glow BG + auto-pausing tutorial popup on first pickup/buy) and casts a bright, soft-fading warm light sphere around the Bot at night. Auto-lights mid-evening (`1` Kindling/`Wood Scraps`), burns **`Lard`** passively (pauses beside a lit campfire), with Trader upgrades for **Light Radius** and **Fuel Efficiency**. See [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md).
- **Campfire cooking & `3.0s` channeled Food Regen:**
  - `Cook` hides without raw food (`!atCamp` with raw food at a lit fire shows `Cook` only; opening auto-rests) and cooks `1` piece on a `54px` heat gauge (**Burned** or `0★–3★`) whose **vertical alignment bars shift dynamically per food** (lighter **Eggs/Chicken** further **left** ~`27%/41%`, heavier **Wolf/Pork Chop** further **right** ~`60%/74%` + subtle sizzle drift).
  - **Eating Food (`3.0s` channel → `3.0s` `Food Regen` + `3★` `Well Fed`):** Food channels **`3.0s`** with continuous crunch SFX (`~0.26s` cadence) + swallow finish, **locking movement** until finished (tapping again cancels eating & unlocks movement; damage also cancels free), granting **`3.0s` `Food Regen`** (`+HP/s` & `+EP/s`). **`3★` food** also grants **`Well Fed`** (`+10% Max HP` + passive regen; `[Open]` duration/rates).
- **Camp crafting & workbench mini-game (`game/experiment/crafting.ts`):**
  - **Access & batch UI:** Available at **any camp (no lit fire needed)** via `Craft` button; pauses the Bot like cooking. Shows data-driven `RECIPES` (see [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md)), `owned/needed` slots, a scrap picker previewing output star, batch buttons (`5×` / `10×` / `20×` = `1 / 2 / 4` units, **auto-selecting the largest craftable stack** on open, scrap switch, and round finish), and `CRAFT`.
  - **Workbench timing & physical crafting SFX:** After `3-2-1-GO!` (`2.1s`), `54px` closing-ring (`1.68s..1.42s`, `0.26s` late grace, ripe-ring thumb priority) marks spawn `≥24%` apart on fletching/shaft/tip: **Perfect**, **Good**, **Miss**, playing **tactile physical crafting SFX** (wood shave/knock, feather/cord cinch, flint/hammer seat, bundle cinch — never musical chimes).
  - **Difficulty, bonus yield & Masterwork arrows:** Tip material sets the arrow's fixed star (`0★` Wood Scraps `3` marks, `1★` Stone `4`, `2★` Metal Scraps `5`, `3★` Bronze `6`; rings `1.68s..1.42s`). Doing well (`0 Miss`) yields **extra bonus arrows** (`+1..+2` per `5×` unit), while **all Perfect** crafts same-star **Masterwork** arrows (`+4 / +6 / +9 / +13` flat bow damage + highlighted golden name & `MW` tag, star unchanged).

---

## Stats, Progression & Loot Rules

### 4-Stat Parent/Child System (`game/experiment/stats.ts`)

Leveling grants **`+3 SP`** (`UnspentSP`), allocatable only to `PWR`, `SPD`, `ENR`, or `LCK` (`Level` is unmodified).
- **Parent:** `(Base + AddMods) * (1 + MultBonus)` *(in `StatModifiers.mult`, `0.10` = `+10%`)*
- **Child:** `(Base + ParentCurrent * ScalingFactor + AddMods) * (1 + MultBonus)` *(exact scaling factors & costs `[Open]` for tuning)*

| Parent (Color) | Live Derived Child Stats | Notes |
| :--- | :--- | :--- |
| `Level` *(auto)* | `Accuracy`, `AttackEPcost`, `CCchance` | Scales passively with character level (+ subtle `LCK` nudge on `CCchance`) |
| `Power` (`PWR`, Red) | `DamageAmp`, `EPcostMult`, `CritChance`, `PierceCount`, `CCduration`, `EfctChance`, `CCbreak` | `EPcostMult` scales `>1 PWR`; dual-wield `+5%` Crit; `PierceCount` adds arrow pierce; `CCbreak` shortens incoming CC |
| `Speed` (`SPD`, Blue) | `DodgeChance`, `ParryChance`, `BlockChance`, `MoveSpeed`, `AttackSpeed`, `CastSpeed` | `Parry` scales mostly with `SPD` (+ minor `Level`, melee-only); modest reflex `Block`; `CastSpeed` hastens bow/casts |
| `Energy` (`ENR`, Green) | `MaxHP`, `MaxEP`, `HPregen`, `EPregen`, `EfctDuration`, `AbilityRegen` | Sustains vitals, DoT/status duration (`EfctDuration`), and `W1`/`W2` cooldown recovery (`AbilityRegen`) |
| `Luck` (`LCK`, Yellow) | `DropRateMult`, `RareFindMult` *(+ slight `Crit`, `Dodge`, `EfctChance` & `CCchance` nudges)* | Scales drop/chest/relic/Grace odds, intact bandit gear (`30%→55%`), Lucky Treasure Mobs, and lucky procs |
| *Childless combat* | `CritDmgMult`, `BlockDmgRdct`, `MinBasicAtkDmg`, `MaxBasicAtkDmg` | Modified by weapons, shields, mutations, and buffs |

### Core Loot & Equipment Laws

Full creature stats/drops, `0★–3★` Cloth names, weapon/arrow tiers, scrap mappings, and recipes live in [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md). Core invariants:
- **Visible modular equipment:** Each worn piece renders independently over the boxer-clad Bot (`10` slots, offscreen composited per human). **No physical/magical resists and no durability** — armor adds HP, EP, and Stat bonuses only.
- **3-of-a-kind star combine (`0★–3★`, `5★` `[Deferred]`):** `3` matching gear copies at the same star (bag + equipped) combine into `1` next-star piece, upgrading stats (`[Open]` step sizes), `32×32` icon, and worn sprite (`0★` partial → `3★` thick padded). Arrows do **not** combine.
- **Chaos Gem enchanting (`+1` to `+3`):** Equipment (armor & weapons) enchants up to **`+3`** using **`Chaos Gems`**, with rising failure odds that consume the `Chaos Gem` and reset previous enchants on that item (`+0`), and escalating per-level visuals (**particles, animated shader, glow**).
- **70% Bandit gear destruction:** Defeated Bandits destroy `70%` of worn gear into material-matched scraps (`Battle`, `Wood`, `Stone`, `Metal`, `Leather` — `Rusty Metal Scraps` retired in favor of `Stone`) at base Luck (`30%` intact base → `55%` cap with `LCK`).
- **Gold, `0★–3★` corpse chests & animal loot bags:** Armed kills bundle Gold, surviving gear (`30%–55%`) & `70%` scraps into **`0★–3★` Chests**; wildlife drops **`0★–3★` Loot Bags** (`LOOT` tag) — full tiers in [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md).
  - Ground containers batch via `ContainerBatch`, merge nearby same-category drops into multi-parcel containers (`0★→3★` visual upgrade, zero loss), cap visible white auras (`LootAuraBatch`) to the **nearest `10`**, and open stacked inside Inventory (`MENU` **`Loot: Both / Swipe / Tap`** `[Experiment]`).
- **Goblin Trader & Pack Mule:** Spawns randomly at camps (`5–20m` stay), travels mostly off-road with occasional road crossings, plays spoken English quips, and gates Shop/Sell access by proximity.

---

## Inventory, Trader & Gameplay HUD

### Left-Docked Portrait Inventory (`game/experiment/inventory.ts`)

- **Live non-pausing layout:** Docks left (`min(304px, calc(100% - 76px))` wide down to `#hud-lower`) in `70%` black (`rgba(0, 0, 0, 0.7)`), keeping the right meadow, lower HUD, and auto-run/combat live, while rendering **on top of `#top-left` distance/FPS/buffs** (`#top-left` sits behind open Inventory/Equipment UI). Bottom-right HUD Bag button switches to `CLOSE ×` (tapping open right meadow also closes).
- **Camp paperdoll vs Run bag-only:** At camp (`Play` mode, or anytime in `Dev`), top area displays **opaque** `[Left equip col 42px]` – `[Center panel: Bot Lv. N + exact 2×64 live Bot preview + color-coded 2×2 PWR/SPD/ENR/LCK grid]` – `[Right equip col 42px]` (SP spends exclusively via HUD `#lvl-box`). Outside camp (`Play` mode), shows **Bag only**.
- **Folder tabs & `200`-slot adaptive grid:** `4` tall (`42px`) connected folder tabs (`All`, `Armor`, `Weapons`, `Misc`; active tab merges into grid background; combinable dots) above a `5-column` `1:1` square `200`-slot scrollable grid (**always displays at least `3` rows / `15` slots even when empty**; shows max fitting whole rows `≥ 3` at Camp and `3` rows scrolling above `3` while running).
- **Auto-sort, stacking & borders:**
  - Auto-sorts by type: Relics/Grace → Chests → Weapons *(+ Arrows in `Weapons` tab)* → Armor → Food/Drinks → Firewood/Kindling → Other Loot.
  - Non-equipment stacks by ID (`×N` badge; tap uses/opens `1`; drag-to-sell sells full stack); gear stays `1`-per-slot at native `32×32` with immutable slot `uid`s.
  - **Full-bag (`200/200`) overflow:** Excess chest rewards, crafted arrows, cooked food, and unequipped `W2` off-hands spill onto the ground at the Bot's feet (`1.5s` pickup-settle guard); uncollectable ground items are skipped by auto-loot (`"Bag is full"` walk-over toast) so `Play` auto-run never stalls.
  - Regular gear uses neutral dark borders (glowing outlines reserved for HUD Relics, Grace, unopened Chests, enchanted gear, and green combinables). Consumables display **bright soft interior gradients by type** (neutral `#5e5344` borders): **Emerald Green** (Cooked HP Food), **Warm Amber-Red** (Raw Uncooked Food), **Mana Sky-Blue** (EP Drinks), **Arcane Purple** (`10m` Buffs).
- **Combine, inspect & drag gestures:**
  - Vertical swipe scrolls; horizontal drag grabs an item to **drag-to-drop** onto the right meadow (with a `10m` / `600s` pickup-ignore guard so intentional drops stay left alone) or sell.
  - **Hold** any item (Bag, Equipped, Shop) to open an upper-viewport (above-thumb) RPG info card (stats, stars, skill, effects, gold value).
  - **Tap-to-combine (`0★–3★`):** All armor, bows, and **all 7 1H melee weapon lines** (`0★–3★` chains) highlight **every** full `3×` group (`3, 6, 9…`) in green with floating sparkles — tapping any combines immediately with forge VFX + escalating chime SFX.
- **Goblin Trader Shop, Sell Area & Batch Auto-Sell `[Experiment]`:** Shop & Sell Area unlock near the Goblin Trader (`Trade` opens Inventory; drag items to yellow **Sell Area** or pull down the `3×2` **Shop drawer** rolling `52/30/14/4%` `0★–3★` gear + `LCK`, `10G` `REFRESH`, plus **`FLASK`** upgrades).
  - **`Mark Sell` `[Experiment]`:** Isolated Bag toggle lets players tap or drag-tag items while running (protecting unopened Chests/Packs, Grace, and un-unlocked HUD Relics) and **auto-sells** them on entering `TRADER_INTERACT_DIST`.

### Gameplay HUD (`BR_gameplay_UI_5_Concept.png` Proportions)

- **Upper-left (`#top-left`) & Long-Press MMO Tooltips (`.rpg-tip`):** Distance, FPS, and buff icons with duration bars + countdowns (`10m`..`1s`). **Long-pressing** any active buff **or any lower-HUD skill/feature** (`Gold Shots`, `Food`, `Drink`, `Golden Potion`, `W1`, `W2`, `Divine Rescue`, `Grace`, `Gold`, `Level` — even while locked/disabled, without triggering clicks) opens a structured, color-coded MMO tooltip (header/status badge → stat/cost/CD/range chips → effect → footer).
- **Upper-right stack:** `MENU` (`Mode: Play/Dev`, `Load 3★ Test Gear` / `Horde Test` / `Bullet Wave (600)` in Dev, `Loot: Both/Swipe/Tap`, integer-scale `Res W×H`, `Full screen`, `Time`, `Fog`, `Weather`, `Audio`), `SOUND/MUTED`, and `PAUSE/PLAY` (`P`, ducks audio to `15%`).
- **Lower HUD — 7-Button Action Row (left → right):**
  1. **Gold Shots** *(stackable consumable; `×N` badge)* — Soulshot toggle for **`2×` damage** (melee, bow & skills), ground aura + hit starburst VFX/SFX (no character body gold tint). Consumes **`1` Gold Shot per hit** (bought `×5` for `20G` at Trader or looted in `1–4` stacks; auto-pausing tutorial on first acquisition; auto-off at `0`).
  2. **Food Slot** & **3. Drink Slot** — WoW-style square auto-slots loading best food (`3.0s` channeled eat → `3.0s` HP/EP `Food Regen` + `3★` `Well Fed`) and highest-EP drink (`★` + `×N`); **hidden outside Camp** and usable **at Camp only**.
  4. **Golden Potion** *(artifact-unlocked)* — cyan-elixir emergency flask restoring flat HP & EP (`+75/+35` base up to `+310/+150`) for a **steep flat Gold use-cost** (`25G` base down to a **`14G` minimum floor**); **Goblin Trader (`FLASK` tab)** sells separate **Restore Amount** (`35/75/145/260G`) and **Sip Gold Cost** (`45/95/180G`) upgrades.
  5. **Weapon Special 1 (`W1`)** & **6. Weapon Special 2 (`W2`)** — larger center-right circles (`Piercing Shot` + `Shot` when using a bow), paired below with **two dedicated per-ability bars**: **Top Bar = `W1` cast/cooldown/EP bar + `W1` ability name**, **Bottom Bar = `W2` cast/cooldown/EP bar + `W2` ability name** (dimmed/blank when empty).
  7. **Divine Rescue / Rescue Strike** *(artifact-unlocked)* — Castle Fight panic starburst: spends **`1 Grace` per cast** to wipe all on-screen PvE enemies while leaving loot intact (**no per-stretch cap** — castable anytime `Grace ≥ 1`, even with `0` enemies on screen).
- **Resource strip:** Gold coin + **centered** gold count in steady-width (`min-width: 86px`) background pill (left, zero neighbor shift whether Food/Drink above are shown or hidden), dual `W1`/`W2` ability cast/name bars (center), Grace feather + count (right).
- **Bottom character bar:**
  - **Level badge (`#lvl-box`, left):** Toggles a fixed-geometry **vertical right-docked 4-stat column** if `UnspentSP > 0` (stays open when tapping elsewhere; zero shift while spending SP) or full Stats sheet if `0`. When `UnspentSP > 0`, pulses a golden `+` for `15s` then settles into a shimmering outline with rising particles.
  - **Center bars:** Bot name + Green HP & Blue EP bars with independent dynamic dividers (HP `2→10` up to `1,000 HP`; EP offset `-1`, `1→9` up to `500 EP` so ticks never align) + `10`-segment XP bar.
  - **Bag button (right):** `I` / `Tab`, showing `used/200` (or `CLOSE ×` when Inventory is open).
- **Borderless system messages & mobile screen:** System messages (`<output>`) render as single-line **borderless** (`border: none`) pill whispers (`18×18` sprites + stat/gold tokens; pickups show **sprite-only** `34×34` chips) anchored **above `#hud-lower`** normally, and docking **below the main HUD at the very bottom of the screen** whenever Inventory is open or when above-HUD popups/buttons occupy the normal location. Mobile touch defaults to fullscreen with `wakeLock`.

---

## Death, Artifacts, Grace & Audio

- **HUD Artifact unlocks & Grace items:** A new Bot starts with **`0 Grace`** and empty HUD slots for `Gold Shots` (fills once holding Gold Shot consumables), `Golden Potion` (`Golden Flask` relic), and `Divine Rescue` (`Divine Rescue Seal` relic). Relics and stackable `Grace Feather` items enter Bag first: tapping a relic permanently unlocks its HUD slot with an auto-pausing tutorial popup (duplicates sell to Trader); tapping a `Grace Feather` consumes `1` for `+1 Grace`.
- **Grace revival vs permadeath:** **`1 Grace = 1 extra life`**. At `0 HP` with `Grace ≥ 1`, consumes `1 Grace` and revives with crimson-red VFX, a downward-drifting animated Grace feather sprite, and resurrection SFX (`[Open]` revival HP & position). At `0 HP` with `0 Grace`, dramatic death SFX plays, the Bot is permanently deleted, and **Bot Lost** offers **Start New Bot** (`[Open]` cross-Bot inheritance/stash).
- **Level-up presentation & fast-level governor:** Full staggered volumetric **3D divine light cylinder pillars** (`outerCyl`/`coreCyl` + flare cone + dual rings + sparks + choir/fanfare/thunder) play on normal level-ups; **fast-leveling detection** (multiple level-ups within `4.5s` or `2+` levels at once) switches temporarily to **1 single lightweight 2D beam quad** + soft chime (skipping choir/thunder/particles/flash).
- **Audio direction (`game/experiment/audio.ts`):**
  - **Bespoke SFX, unarmed/beast separation & multi-sample variety:** Every mechanic ships with tactile SFX (`2–4` round-robin samples via PixelLab `create_sound_effect`, `-36%` combat mix). **Unarmed fighters never play metallic/weapon swoosh SFX** (using `3×` non-metallic air-whoosh & punch/kick thuds), and **weaponless beasts use multi-variant (`3×`) family-specific attack & being-hit (`hurtSfx`) samples** (fowl, livestock/boar, predator, spider, slime/fungal).
  - **World & UI cues:** Audible proximity campfire crackle; spoken English Goblin Trader quips; Soulshot Gold Shots, Golden Potion, Rescue Strike thunder, fire ignition, coins, chests/loot bags, equip/combine/level chimes, and UI clicks.
  - **Ambience-first & location music:** Continuous day/night/rain/storm loops and proximity fire crackle; soft lute/flute/strings play occasionally, while picking a **Crossroads** branch triggers a **Dark Souls location reveal + stinger after `15s` running**, followed `~12.5s` later (`27.5s`) by its unique chill track (e.g. war-like chill march for `Warlord's Pass`).
  - **Strict Web Audio lifecycle:** Uses Web Audio API exclusively (no `HTMLAudioElement` background media session) and suspends/silences immediately on app switch, blur, screen lock/dim, or tab close.

---

## Visual, Build & Baseline Smoke Test Summary

- **Visual identity:** Semi-realistic warm HD pixel art, top-down front 3/4 view, blank-headed humans sharing one `64px` (`96×96` cell) 8-dir body/rig (`e4c8a309-ec5d-464e-a370-4436361e1f7d`). Prompt rules, canvas sizes, and scenery placement rules live in [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md).
- **Engine & deploys:** Babylon.js WebGL 2 (`game/experiment/`; retired Phaser dependency & files removed). `npm run phone` serves LAN port `4173` (close `npm run dev` first). Pushing `main` deploys `/` (`https://orbital-spider.github.io/botrun-2d/`) and `/library/`. See [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/MAP_EDITOR.md](docs/MAP_EDITOR.md).
- **Baseline playable smoke test:** Lobby → `Run` → encounter → intervene → earn wearable gear → equip at camp → verify sprite alignment while running/attacking (gloves expose alignment best) → test both `0 HP` outcomes (`Grace ≥ 1` revival vs `0 Grace` permadeath).

---

## Open Questions & Deferred Ideas

- **Open (`[Open]`):** Expanded camp crafting (**craftable Gold Shots**, **craftable basic Cloth gear**); exact `EPB` curve & mutations; Flask/Lantern upgrade prices; loot/chest odds & pack gold; star stat steps & parent/child scaling; `Food Regen` rates & `Well Fed` duration; bow `1★–3★` names; fire burn times; Grace revival HP/pos; cross-Bot stash; `Chaos Gem` drops, UI & `+1..+3` odds/stats; prod camera size.
- **Deferred / Not Current Design (`[Deferred]`):** `5★` gear combine (capped at `3★` now); Mid-grade **Leather** (`0★–3★`) and High-grade **Metal** (`0★–3★`) armor + **Skeletons** & new biome art (gated on PixelLab quota renewal); optional extra human body attack clips (superseded if 3D weapon quads cover swings); sprite normal maps; timed rounds, ranked PvP, fixed arenas, node maps, and cross-weapon-type fusion.

---

## Current Work

**Great Plan Slices 1–6 complete ([docs/BUILD_LOG.md](docs/BUILD_LOG.md)); Slice 5 pushed (`a5e1fca`); Slice 6 + Round-2 refinements awaiting playtest (`2026-12-11`).**
- **Built in Slice 6 (+ `2026-12-12` polish):** `2×`-wide `3 × 1280×2048` ground ring, per-Bot roads, `15s` `#location-reveal` + branch music, edge-trigger Camp Rest with free walk & auto-exit, `#camp-actions` pyramid (`Trade` hides `Equip`), `2×`-brighter `Improvised Lantern` (tutorial popup + gold radial BG + `Lard` fuel), consumable `Gold Shots` (`×5` for `20G`), locked eating + tap-cancel + continuous crunch SFX, right-vertical SP picker, `18` V3 mob variants + Bandit skin tones, and fixed overhead nameplate UV batching.
- **Art status:** Slice 4.5 V3 sprites pushed (`1b25309`) + `18` V3 mob variants & refreshed mob/tree animations live; placeholders remain for `loot-raw-chicken.png`, `loot-egg.png`, `weapon-bow-1..3.png`.
- **Next ([docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md)):** `Slice 7` 3D Weapon Cards & `+1..+3` Enchants → `Slice 8` Biomes, `8`-dir Skeletons (`Lead Jab`), Leather/Metal (`3`-candidate gate) & Ore Mining.
