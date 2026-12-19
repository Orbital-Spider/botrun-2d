# Botrun 2D — Camp, Fire, Cooking, Crafting & Gathering

Read this file when working on camp rest, fire lighting, the Improvised Lantern, cooking, food eating/buffs, the camp crafting workbench, single-tap world gathering, tree woodcutting, or Stardew Valley-style fishing (`0★–3★` Fishing Rods). For recipe ingredients, food tiers, and loot items, see [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md).

---

## Camp Rest, Contested Camps & Placement

- **Edge-trigger Camp Rest & auto-exit:** Entering a **clear** camp's visual area (dirt clearing/tent ellipse, not a cramped circle) triggers **Camp Rest** right at its outer edge.
  - While resting, tap anywhere (including the road) to walk freely; **auto-run resumes automatically once you leave the camp radius** (no `Rest/Continue` button).
  - Opening Bag or Craft at camp auto-rests.
- **Camp rarity, size tiers & Forge camps:**
  - Camps are sparse (`~1` per `2–3` chunks, `3×` rarer) and pushed further off-road (with a subtle dirt turnout) so the Bot never auto-runs into one along the main trail.
  - **Camp size variation & biome-themed camps (`Slice 10`):** Camps vary across **Small Trail Bivouacs**, **Medium Wayfarer Camps**, and rarer **Large Forge Camps** featuring a **Field Forge & Anvil** required (along with **`Coal`**) for metal smelting & forging.
  - **Starter Haven Forge & Biome Camp Sets:** Starter Haven also includes a starter Field Forge; road camps dress with biome-themed shelters, supply clusters, racks/firewood, and Forges across `Temperate`, `Desert`, `Snow`, and `Undead`.
  - **Hidden off-road camps** occasionally spawn deeper in the `2×`-wide wilderness with **no road turnout** and a small discovery reward.
- **Contested camps:** Overrun camps (e.g., `Bandit Chieftain` + Raiders) block Camp Rest and `#camp-actions` until every enemy defending the camp is cleared.
- **Camp-only actions:** Equipping (`Play` mode) and eating/drinking are **camp-only**. **Combine** works anywhere.

---

## Campfire Burn States, Lighting & Utility Buttons

- **Burn states & rest regen:**
  - Camps spawn either lit (`45–240s`, guaranteeing ≥1 lit & ≥1 cold per stretch) or cold.
  - **Cooking** requires a lit fire.
  - Camp Rest grants modest regen (`1.25×` unlit, `1.45×` lit) so **Food & Drink** do the heavy lifting.
- **Lighting cold pits (`Light Fire`):** Spends `1–3 Firewood` + `5 Kindling` (`Dry Grass`, `Battle Scraps`, or `Wood Scraps`; gear never burns).
- **Shared camp utility buttons (`#camp-actions`):**
  - Large (`~56px`, native `32×32` icons) utility buttons (`Equip`, `Cook`, `Light Fire`, `Craft`, `Trade`) stay in **stable positions**.
  - Stack as a **normal pyramid** (wider base of max `3` buttons/row, never inverted).
  - When `Trade` is visible near the Goblin Trader, hide `Equip` (`Trade` wins).
  - All camp popups share `70%` black (`rgba(0, 0, 0, 0.7)`), `#6b5a42` borders, and `44×48` slots.

---

## Improvised Lantern & `Lard` Fuel

- **Acquisition & inventory display:** Bought for `60G` at Goblin Trader (or rare loot/chest drop). Sits in Bag with a warm subtle gold radial glow background and triggers an auto-pausing tutorial popup on first pickup/buy.
- **Night light, `2×` overall radius & auto-lighting:** Casts a `2×`-brighter, **`2×`-wider overall radius (`276 / 316 / 356 / 392 px` across base + `3` Trader upgrades, up from `138..196 px`, doubling 3D fog carving in tandem)** soft distance-fading warm light sphere around the Bot at night. Auto-lights mid-evening by spending `1` Kindling (`Dry Grass`/`Battle Scraps`/`Wood Scraps`).
- **Fuel, live info & upgrades:** Burns **`Lard`** passively while lit at night and **pauses Lard burn while resting beside a lit campfire**. The Lantern inspect card & tutorial popup display live material consumption (`1 Kindling / night`, exact `1 Lard / Xs` burn rate, and remaining `Lard` reserve). Goblin Trader sells separate **Light Radius** and **Fuel Efficiency** upgrades (`[Open]` prices/tiers; see [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)).

---

## Campfire Cooking & `3.0s` Channeled Eating

- **Cooking popup (`Cook`):**
  - Hidden when carrying no raw food (`!atCamp` with raw food beside a lit fire shows `Cook` only; opening auto-rests).
  - Cooks `1` piece on a `54px` heat gauge (**Burned** or `0★–3★`) whose **vertical alignment bars shift dynamically per food** — lighter **Eggs/Chicken** further **left** (`~27%/41%`), heavier **Wolf/Pork Chop** further **right** (`~60%/74%`), plus subtle sizzle drift.
- **Eating Food (`3.0s` channel → `3.0s` `Food Regen` + `3★` `Well Fed`):**
  - Eating at Camp channels for **`3.0s`** with continuous rapid crunch SFX (`~0.26s` cadence + swallow finish) and a compact progress bar on the Bot.
  - **Locks movement** until finished; tapping again cancels eating & unlocks movement (taking damage also cancels free without consuming the item).
  - Completing the channel consumes `1` food and grants **`3.0s` `Food Regen`** (`+HP/s` & `+EP/s`, per-food profiles in [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)).
  - Completing any **`3★` food** (`Golden Feast`) also grants **`Well Fed`** (`+10% Max HP` + sustained passive `HPregen`/`EPregen`; `[Open]` duration/rates).

---

## Camp Crafting Workbench (`game/experiment/crafting.ts`)

- **Access & batch UI:**
  - Available at **any camp (no lit fire needed)** via `Craft`; pauses the Bot like cooking.
  - Displays data-driven `RECIPES` ([ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md)), `owned/needed` slots, a scrap picker previewing output star, batch buttons (`5×` / `10×` / `20×` = `1 / 2 / 4` units), and `CRAFT`.
  - **Auto-selects the largest craftable stack** on open, on scrap switch, and after each round finishes.
- **Workbench timing & physical crafting SFX:**
  - After `3-2-1-GO!` (`2.1s`), `54px` closing-ring marks (`1.68s..1.42s`, `0.26s` late grace, ripe-ring thumb priority) spawn `≥ 24%` apart on fletching/shaft/tip.
  - Grades each tap **Perfect**, **Good**, or **Miss**, playing **one consistent, distinct sound per tap quality** so players tell quality by ear: dull wood slip (**Miss**), steady timber knock (**Good**), and an exciting forged-strike + ascending golden harmonic shimmer (**Perfect** top tier).
- **Difficulty, bonus yield & Masterwork arrows:**
  - Tip material sets the arrow's fixed star and mark count: `0★` Wood Scraps (`3` marks), `1★` Stone (`4`), `2★` Metal Scraps (`5`), `3★` Bronze (`6`), with faster rings (`1.68s..1.42s`).
  - Doing well (`0 Miss`) yields **extra bonus arrows** (`+1..+2` per `5×` unit).
  - **All Perfect** crafts same-star **Masterwork** arrows (`+4 / +6 / +9 / +13` flat bow damage + highlighted golden name & `MW` tag, star unchanged).

### Slice 10 Refining & Bite-Sized Workbench Flow (Confirmed)
- **Progressive Mobile UX ("Small Bites", `#craft-pop`):** Opens to **two tall (`92px`) iconic buttons (`CRAFT` & `REFINE`)** → **zero-scrollbar grid picker** (`6` `3×2` category tabs incl. `Wings` + `2`-col Craft cards; `3×4` Refine tiles showing all `12` recipes at once).
  - Tapping a recipe opens a **focused single-recipe card** (`have/need` pills, `0★–3★` tier picker on Arrows/Wings, tall `44px` `Refine <Mat> →` jump w/ smart return, `50px` batch/action row) → **distraction-free `132px` mini-game arena**.
- **Per-Material Refining Mini-Games (`refining.ts` — Confirmed):** Material-specific `~2–3s` touch mini-games (`312×132` canvas, `+1` Perfect bonus yield): *Whittle/Scrape* (`3` grain swipes for wood/cloth/hide), *Crush/Knap* (`3` rhythm ring strikes for stone/gold dust/essence), and *Forge Bellows* (hold heat inside orange melt band for Coal/Iron/Shells).
- **Semi-Realistic Material Chain & Arcane Wings (Confirmed):** Refines raw drops into `Arrow Shafts`, `Knapped Stone Tips`, `Cloth Bolts`, `Coarse Thread`, `Cured Leather`, `Spun Silk Cord`, `Leather Straps`, `Iron Ingots`, `Gold Dust`, `Sacred Essence`, and `Brittle Shells`.
  - Feeds `0★` Cloth/Leather/Metal/Back gear (`+1` Master-Stitched on All-Perfect), `0★–3★` **Arcane Wings** (`Chaos Gems`, `Grace Feathers` from Bag or `Grace` pool, `Sacred Essence`, `Aether Quartz`, `Gold Dust`, `Feathers`), `Quiver Refill (+100)`, pill `Gold Shots (×15/×18)`, and pre-stocked `200`-arrow Magical Quivers; metal smelting/forging requires a **Forge Camp + `Coal`**.

---

## World Gathering & Woodcutting Minigame (`game/experiment/woodcutting.ts`)

- **Sparse auto-spawning gather pop-ups (single-tap, no minigame):**
  - Out of combat, up to `≤ 3` nearby category-varied gather pop-ups appear automatically over curated chunk-local `(chunkId, localNodeIdx)` spots.
  - Tapping a pop-up walks the Bot over to harvest:
    - **Yellow / Dry Grass Tufts only** → `Dry Grass` kindling (green grass tufts & wildflowers excluded).
    - **Camp / Roadside Firewood Stacks** → `1–3 Firewood` (visibly depletes stack).
    - **Small Loose Stones (`32×32` clusters only)** → `Stone` (feeds `1★` Stone-Tipped Arrows; `48px`/`64px` boulders are non-gatherable and reserved for Slice 8 Ore Mining).
- **Roadside Altars / Mossy Stone Shrines (`stone_cairn`, Escalating Holy-Sign Prayer Mini-Game, `#pray-pop`):**
  - Approaching an unused Altar/Shrine (`≤ 175px`) displays a prioritized round praying-hands gathering pop-up.
  - **Buff cap (`max 3`) & escalating difficulty:** Players can hold up to **all `3` distinct Shrine Blessings** (never past `3`; each success rolls only from unowned blessings, and altars block with `"All 3 Shrine Blessings Active"` once all `3` are active). Each active prayer buff makes subsequent altar rituals harder:
    - *`0` active buffs (Standard):* `3` bold holy signs (`3.0s` each), forgiving stroke corridor, `15% Max HP` smite backlash on fail.
    - *`1` active buff (`HARD`):* `4` signs (`2.35s` each), tighter stroke precision, adds **Sacred Seal (`◇`)**, `20% Max HP` smite backlash on fail.
    - *`2` active buffs (`TRIAL`):* `5` signs (`1.85s` each), strict stroke precision, adds **High Cross (`‡`)**, `25% Max HP` smite backlash on fail.
  - **Strict fail rule:** Missing a sign's window or breaking a stroke fails immediately, consuming the altar and striking the Bot with non-lethal divine smite damage (Gold Shot hit SFX + impact VFX). Combat interruption closes cleanly.
  - Completing all signs consumes the altar's charge (shrine stays standing intact) and grants `1` unowned **10-minute (`600s`) Prayer Blessing**, each with its own **heavenly Diablo-2-style shrine SFX and distinct 3D blessing VFX**:
    - **Blessing of Iron (`prayer_ward`):** `+15% Max HP`, `+2.0 HP/s` steady regen, `+10% Block Chance` (cathedral bell + steel-cyan sanctuary rings & 4 rising ward pillars).
    - **Blessing of Fortune (`prayer_fortune`):** `+6 LCK` (Crit, Drop & Rare Find) and `+25% Bonus Gold & XP` (celestial harp/coin chime + golden halo rings & treasure star fountain).
    - **Blessing of Zeal (`prayer_zeal`):** `+4 PWR`, `+4 ENR`, and `+12% Attack & Cast Speed` (sacred flame brass swell + fiery whirlwind vortex & blazing pillar).
- **Axe-gated Tree Woodcutting ("Slash-the-Notch", `#chop-pop`):**
  - Trees spawn axe pop-ups **only when owning an Axe or Woodcutter's Hatchet** (equipped or in Bag).
  - **Chopping Stump w/ Embedded Hatchet** (`48×48`, **rare** spawn in roadside camps `12%`, hidden off-road camps `24%`, abandoned camps `15%`, and woodcutter clearings `~22–24%`) spawns a prioritized round single-tap gathering pop-up to pull the **Woodcutter's Hatchet** (`weapon-hatchet`).
    - It is a **no-star** (no `0★` badge or star text anywhere) improvised `1H` utility weapon (`+2 PWR`, better than unarmed but weaker than `0★` gear) that unlocks Tree Chopping at baseline yield while `0★–3★` combat Axes keep their `+1/+2` bonus wood/scraps.
  - Tapping walks the Bot to the trunk and opens `#chop-pop` (`8 / 12 / 18` chop bars by tree size).
  - Uses `2×`-thick target cut-lines (`30px` corridor, `5.2px` centerline, `±3°` angle variation) and a `1.65s` rhythmic beat gauge: **quick swipe → `0.36s` hold at the end ring**.
  - Repeats strikes on one side and switches sides at most **`1 / 2 / 3` times** (`8 / 12 / 18`-bar trees).
  - Feedback: **Green** (`+2` clean), **White** (`+1` half-good), **Red** (`-1` chop bar Miss penalty) with recorded `wood_chop` (`3` variants) axe-into-timber SFX + `tree_fall` (`2` variants) timber-crash SFX → 3D tree topple + `34×34` loot chips (`Firewood` + `Wood Scraps`, Axe bonus yield).
- **Pickaxe-Gated Ore Mining ("Peck-the-Vein" Fracture Seams, `#mine-pop`, `mining.ts`):**
  - Ore outcrops (**Iron** `6` pips / `1.12s`, **Bronze** `9` pips / `1.00s`, **Gold-Quartz** `12` pips / `0.88s`) spawn pickaxe gather pop-ups **only when owning `Miner's Pickaxe` (`weapon-pickaxe`)** (equipped or in Bag).
  - **Ore Rock w/ Embedded Pickaxe** (`prop-pickaxe-rock`, rare roadside/camp prop) spawns a prioritized single-tap pop-up to pull the **Miner's Pickaxe** (also sold in Goblin Trader `MISC`) — a **no-star** improvised `1H` utility tool (`+2 PWR`, `Crushing Blow`) unlocking Ore Mining at baseline yield while owning/equipping a `0★–3★` combat `Hammer` grants `+1/+2` bonus ore yield.
  - Tapping walks the Bot to the vein and opens `#mine-pop` (`296×126` crisp pixel canvas): a `4`-node spreading fracture seam pulses across the rock; tap the lit weak-spot at **peak glint** for **`+2` Crit** (`+1` Chip off-peak; cold seam or dead rock gives `-1` Bounce) with `mine_pick` SFX.
  - Filling all pips shatters the vein (`vein_shatter` SFX), permanently swaps it to depleted rubble (`prop-vein-rubble-{a,b,c}`), and drops `34×34` loot chips (`Raw Iron Ore`, `Bronze`, or `Raw Gold Ore`, plus Luck-scaled `Chaos Gem` odds on Gold-Quartz). Combat interruption closes cleanly.
  - *Planned refinement (`[Deferred]`):* Keep Fracture-Seam tapping as-is for now; later rework `#mine-pop` into a rhythmic **tap-and-hold** pickaxe cadence (hit → brief pause → hit, similar in feel to `#chop-pop` woodcutting).
- **Undead Forest Grave Robbing (`#grave-pop`):** Intact graves in graveyard mini-locations spawn a gather pop-up rolling buried treasure and/or `1–3` ambush Undead (full rules in [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md)).

---

## Stardew Valley-Style Fishing & `0★–3★` Fishing Rods (`Slice 11`, `fishing.ts`)

- **Pond & river fishing spots:** Out of combat, owning any **Fishing Rod** (`0★–3★`, equipped or in Bag — matching Axe/Woodcutting ergonomics) spawns prioritized bobber gather pop-ups over splashing ripple spots `(chunkId, localNodeIdx)` along ponds, docks, and riverbanks.
- **`0★–3★` Fishing Rod star ladder:** `3`-of-a-kind combinable (`0★ Improvised Willow Rod` → `1★ Ashwood Angler Rod` → `2★ Brass-Reel River Rod` → `3★ Masterwork Bronze Rod`; starter `0★` from pond docks, Workbench, or Trader; `+1..+3` enchantable & rendered via `weapon-cards.ts`).
  - Higher stars widen the green Catch Bar, calm erratic fish darting, speed up reel fill, and boost rare fish & sunken treasure odds.
- **Stardew Valley vertical reel bar (`#fish-pop`):**
  - Cast line into water (`splash` SFX + bobber) → brief wait → **`!` bite cue** + tug SFX opens the vertical reel column.
  - **Hold** touch/mouse/`Space` to accelerate the green **Catch Bar** upward; **release** to let gravity pull it down (with damped top/bottom bounce).
  - Keep the swimming **Fish icon** (distinct AI movement profiles by species/biome: calm drifter, sinker, floater, darter, apex erratic) inside the Catch Bar to fill the right-side Catch Gauge to `100%` before it drains to `0%`.
  - **Sunken Treasure Chest bonus:** Occasionally spawns a treasure chest icon inside the column; holding the Catch Bar over it fills its mini-gauge and grants bonus sunken loot (`0★–3★` Chest, `Chaos Gem`, coins, or gear) when the fish is landed.
- **Campfire cooking synergy:** Caught biome fish (e.g. Meadow Trout, Pond Carp, Golden Eels, Sakura Koi, Crypt Blindfish) cook on lit Campfires (`camp.ts` dynamic heat gauge → `3.0s` `Food Regen` + `3★` `Well Fed` / fish buff profiles).
