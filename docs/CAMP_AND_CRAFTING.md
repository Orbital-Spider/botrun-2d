# Botrun 2D — Camp, Fire, Cooking, Crafting & Gathering

Read this file when working on camp rest, fire lighting, the Improvised Lantern, cooking, food eating/buffs, the camp crafting workbench, single-tap world gathering, or the tree woodcutting minigame. For recipe ingredients, food tiers, and loot items, see [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md).

---

## Camp Rest, Contested Camps & Placement

- **Edge-trigger Camp Rest & auto-exit:** Entering a **clear** camp's visual area (dirt clearing/tent ellipse, not a cramped circle) triggers **Camp Rest** right at its outer edge.
  - While resting, tap anywhere (including the road) to walk freely; **auto-run resumes automatically once you leave the camp radius** (no `Rest/Continue` button).
  - Opening Bag or Craft at camp auto-rests.
- **Camp rarity & placement:**
  - Camps are sparse (`~1` per `2–3` chunks, `3×` rarer) and pushed further off-road (with a subtle dirt turnout) so the Bot never auto-runs into one along the main trail.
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
- **Ore Veins `[Slice 8]`:** Large outcrops/veins will open the **"Peck-the-Vein"** mining minigame (`mining.ts`) for Iron, Bronze, and rare ores.
- **Undead Forest Grave Robbing (`#grave-pop`):** Intact graves in graveyard mini-locations spawn a gather pop-up rolling buried treasure and/or `1–3` ambush Undead (full rules in [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md)).
