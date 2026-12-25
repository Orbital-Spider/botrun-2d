# Botrun 2D — Camp, Fire, Cooking, Crafting & Gathering

Read this file when working on camp rest, fire lighting, the Improvised Lantern, cooking, food eating/buffs, the camp crafting workbench, single-tap world gathering, tree woodcutting, or Stardew Valley-style fishing (`0★–3★` Fishing Rods). For recipe ingredients, food tiers, and loot items, see [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md).

---

## Camp Rest, Contested Camps & Placement

- **Edge-trigger Camp Rest, Starter Haven & Pond Rest:**
  - Entering a **clear** camp's visual area (dirt clearing/tent ellipse; **Starter Haven** `Runner's Hub` uses an expanded clearing `rx 236 × ry 140` with its northern exit clamped at the starter signpost so leaving north past the signpost exits Camp Rest right away) triggers **Camp Rest** right at its outer edge.
  - While resting, tap anywhere (including the road) to walk freely; **auto-run resumes automatically once you leave the camp radius** (no `Rest/Continue` button). Opening Bag or Craft at camp auto-rests.
  - **Pond Rest:** Entering an uncontested off-road pond's bank apron or starting fishing automatically pauses northbound auto-run (`state.atPond`, `"Pond Rest"` chip); tap anywhere on the bank to stroll freely, or walk away from the pond to resume running.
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
  - Large (`~56px`, native `32×32` icons) utility buttons (`Equip`, `Cook`, `Light Fire`, `Craft`, `Trade`) stay in **stable positions**; the Heirloom `Stash` camp button is currently disabled/hidden in both Portrait and Landscape.
  - Camp actions share one centered row 8px above the visible action buttons or the lobby dock, normally at most three buttons (including Stash). Stash retains its original size and moves to an independent centered position below the HUD only if the row is full. Trader proximity is an exception.
  - When the viewport cannot physically fit Stash beneath the fixed HUD, or in the lobby with no main HUD, use a second centered camp row above the HUD/dock instead.
  - Hide Equip when Cook or Light Fire is available, or when Trade is visible; the persistent Bag still allows camp equipment changes.
  - All camp popups share `70%` black (`rgba(0, 0, 0, 0.7)`), `#6b5a42` borders, and `44×48` slots.

---

## Improvised Lantern & `Lard` Fuel

- **Acquisition & inventory display:** Bought for `60G` at Goblin Trader (or rare loot/chest drop). Sits in Bag with a warm subtle gold radial glow background and triggers an auto-pausing tutorial popup on first pickup/buy.
- **Night light, `2×` overall radius & manual toggle (Confirmed):** Casts a `2×`-brighter, **`2×`-wider overall radius (`276 / 316 / 356 / 392 px` across base + `3` Trader upgrades, doubling 3D fog carving in tandem)** warm light sphere around the Bot. **No longer auto-lights** — tap `loot-lantern` in Inventory to toggle **`ON` / `OFF`** (lighting from `OFF` spends `1` Kindling and requires `Lard`).
- **Fuel, live info & upgrades:** Burns **`Lard`** passively while manually lit and **pauses Lard burn while resting beside a lit campfire** (or in the Main Menu). The Lantern inspect card & tutorial popup display live consumption (`1 Kindling` to light, exact `1 Lard / Xs` burn rate, remaining `Lard` reserve). Goblin Trader sells separate **Light Radius** and **Fuel Efficiency** upgrades.

---

## Campfire Cooking & `3.0s` Channeled Eating

- **Cooking popup (`Cook`):**
  - Hidden when carrying no raw food (`!atCamp` with raw food beside a lit fire shows `Cook` only; opening auto-rests).
  - Stacked top-to-bottom: the `54px` cooking bar, the full-width `PUT ON FIRE`/`PULL OFF!` button directly underneath, and the cookable raw items grid below (fixed `max-height` of `2` rows with an internal vertical scrollbar when carrying more than `2` rows while keeping the bar and button fixed in place).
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
- **Difficulty & bonus yield:**
  - Tip material sets the arrow's fixed star and mark count: `0★` Wood Scraps (`3` marks), `1★` Stone (`4`), `2★` Metal Scraps (`5`), `3★` Bronze (`6`), with faster rings (`1.68s..1.42s`).
  - Doing well (`0 Miss`) yields **extra bonus arrows** (`+1..+2` per `5×` unit).
  - Crafted arrows use the common craftsmanship system; the legacy Masterwork arrow IDs remain usable but are no longer crafted.

### Craftsmanship (confirmed, pre-Slice 12)
- All crafted items, including refined materials, ammunition, bait and cooked food, have an independent craftsmanship grade. Uncooked caught fish do not.
- Workbench: all Perfect = Masterpiece; exactly one non-Perfect mark = Excellent; otherwise Good requires at least 35% Perfect marks and no more than 30% Miss marks (rounded to whole marks); Normal for other successful crafts.
- Refining: knapping follows the mark rules; whittling grades clean swipes and completion speed; bellows grades overheating and completion speed. Cooking uses the four existing heat outcome tiers; burnt food remains a failure.
- Stars and enchantment are independent of craftsmanship. Effects and stat scaling are in [COMBAT_AND_STATS.md](COMBAT_AND_STATS.md); colors in [ART_AND_PIXELLAB.md](ART_AND_PIXELLAB.md).
- Combining `3×` gear requires matching item ID and enchant (`+0..+3`) only — crafted items (with quality borders) combine freely with looted/bought Normal items, and the resulting item's quality is the floored average of the three (`Math.floor((q1 + q2 + q3) / 3)`).
- Quiver reservoirs hold one ammunition type and quality at once; incompatible crafted refill output goes into the Bag (or spills if full).

### Slice 10 Refining & Bite-Sized Workbench Flow (Confirmed)
- **Progressive Mobile UX ("Small Bites", `#craft-pop`):** Opens to **two tall (`92px`) iconic buttons (`CRAFT` & `REFINE`)** → **zero-scrollbar grid picker** (`7` category tabs in a 4-col grid incl. `Weaps` & `Wings` + `2`-col Craft cards; `3`-col Refine tiles).
  - Tapping a recipe opens a **focused single-recipe card** (`have/need` pills, `0★–3★` tier picker on Arrows/Wings, tall `44px` `Refine <Mat> →` jump w/ smart return, `50px` batch/action row) → **elevated distraction-free `132px` mini-game arena** (`#craft-pop.in-arena` floats `+96px` above `.cr-go` with a `480ms` post-round click guard so rapid finishing taps never trigger an accidental extra craft).
- **Per-Material Refining Mini-Games (`refining.ts` — Confirmed):** Material-specific `~2–3s` touch mini-games (`312×132` canvas, `+1` Perfect bonus yield): *Whittle/Scrape* (`3` grain swipes), *Crush/Knap* (`3` rhythm strikes), and *Forge Bellows* (hold heat inside melt band).
- **Semi-Realistic Material Chain, `0★` Weapons & Arcane Wings (Confirmed):** `Iron Ingot` takes `3×` ore (`6× Raw Iron Ore`, `9× Metal Scraps`, or `2× Ironsnout` + `1× Coal` at a Forge).
  - Feeds `0★` Armor (`Cloth` `2×` thread, `Leather` `2×` leather, `Metal` `3×` mats at Forge), **`8` craftable `0★` starter weapons** (`Club`, `Shank`, `Hammer`, `Short Bow` at Workbench; `Mace`, `Axe`, `Shortsword`, `Spear` at Forge), `Back` gear, **`0★–3★` Arcane Wings** (`0/1/3/6` Grace from Bag or `Grace` pool + Chaos Gems/Essence), `Quiver Refill (+100)`, and pill `Gold Shots`.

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
    - **Blessing of Iron (`prayer_ward`):** `+15% Max HP`, `+4.8 HP/s` steady regen, `+10% Block Chance` (cathedral bell + steel-cyan sanctuary rings & 4 rising ward pillars).
    - **Blessing of Fortune (`prayer_fortune`):** `+6 LCK` (Crit, Drop & Rare Find) and `+25% Bonus Gold & XP` (celestial harp/coin chime + golden halo rings & treasure star fountain).
    - **Blessing of Zeal (`prayer_zeal`):** `+4 PWR`, `+4 ENR`, and `+12% Attack & Cast Speed` (sacred flame brass swell + fiery whirlwind vortex & blazing pillar).
- **Axe-gated Tree Woodcutting ("Slash-the-Notch", `#chop-pop`):**
  - Trees spawn axe pop-ups **only when owning an Axe or Woodcutter's Hatchet** (equipped or in Bag).
  - **Chopping Stump w/ Embedded Hatchet** (`48×48`, **rare** spawn in roadside camps `12%`, hidden off-road camps `24%`, abandoned camps `15%`, and woodcutter clearings `~22–24%`) spawns a prioritized round single-tap gathering pop-up to pull the **Woodcutter's Hatchet** (`weapon-hatchet`).
    - It is a **no-star** gathering tool (`stats: {}`, zero combat stats or weapon skills) that works directly from Bag with 3D swing visuals to unlock Tree Chopping at baseline yield (flimsy `2–4` damage if equipped), while `0★–3★` combat Axes keep their `+1/+2` bonus wood/scraps.
  - Tapping walks the Bot to the trunk and opens `#chop-pop` (`8 / 12 / 18` chop bars by tree size).
  - Uses `2×`-thick target cut-lines (`30px` corridor, `5.2px` centerline, `±3°` angle variation) and a `1.65s` rhythmic beat gauge: **quick swipe → `0.36s` hold at the end ring**.
  - Repeats strikes on one side and switches sides at most **`1 / 2 / 3` times** (`8 / 12 / 18`-bar trees).
  - Feedback: **Green** (`+2` clean), **White** (`+1` half-good), **Red** (`-1` chop bar Miss penalty) with recorded `wood_chop` (`3` variants) axe-into-timber SFX + `tree_fall` (`2` variants) timber-crash SFX → 3D tree topple + `34×34` loot chips (`Firewood` + `Wood Scraps`, Axe bonus yield).
- **Pickaxe-Gated Ore Mining ("Peck-the-Vein" Fracture Seams, `#mine-pop`, `mining.ts`):**
  - Ore outcrops (**Iron** `6` pips / `1.12s`, **Bronze** `9` pips / `1.00s`, **Gold-Quartz** `12` pips / `0.88s`) spawn gather pop-ups **only when owning `Miner's Pickaxe` (`weapon-pickaxe`)** (equipped or in Bag), displaying the matching **Iron Ore / Bronze / Gold Ore** icon for that vein (no pickaxe icon).
  - **Ore Rock w/ Embedded Pickaxe** (`prop-pickaxe-rock`, rare roadside/camp prop) spawns a prioritized single-tap pop-up to pull the **Miner's Pickaxe** (also sold in Goblin Trader `MISC`) — a **no-star** gathering tool (`stats: {}`, zero combat stats or weapon skills, works directly from Bag with 3D swing visuals, flimsy `2–4` damage if equipped) unlocking Ore Mining at baseline yield while owning/equipping a `0★–3★` combat `Hammer` grants `+1/+2` bonus ore yield.
  - Tapping walks the Bot to the vein and opens a **narrower `236px` `#mine-pop`** (`224×244` canvas, top-of-stage status pill, **`256px` `4×` enlarged ore boulder**): a `2.5×`-enlarged `4`-node fracture seam (`HIT_RADIUS = 62`) pulses across the rock; tap the lit weak-spot at **peak 8-ray glint** for **`+2` Crit** (`+1` Chip off-peak; `-1` Bounce miss) with expanding shockwave rings, `4–9px` sparks, `22px` outlined strike tags & `mine_pick` SFX.
  - Filling all pips shatters the vein (`vein_shatter` SFX), permanently swaps it to depleted rubble (`prop-vein-rubble-{a,b,c}`), and drops `34×34` loot chips (`Raw Iron Ore`, `Bronze`, or `Raw Gold Ore`, plus Luck-scaled `Chaos Gem` odds on Gold-Quartz). Combat interruption closes cleanly.
  - *Planned refinement (`[Deferred]`):* Keep Fracture-Seam tapping as-is for now; later rework `#mine-pop` into a rhythmic **tap-and-hold** pickaxe cadence (hit → brief pause → hit, similar in feel to `#chop-pop` woodcutting).
- **Undead Forest Grave Robbing (`#grave-pop`):** Intact graves in graveyard mini-locations spawn a gather pop-up rolling buried treasure and/or `1–3` ambush Undead (full rules in [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md)).

---

## Stardew Valley-Style Fishing, Terraria Bait & `0★–3★` Fishing Rods (`Slice 11`, `fishing.ts`)

- **Pond, river & Floating Debris fishing spots:** Out of combat, owning any **Fishing Rod** (`0★–3★`, equipped or in Bag) spawns prioritized gather pop-ups over `50%`-opacity splashing ripple spots (`2–3` hooked charges — both landing AND escape deplete `1` charge; unhooked missed `!` bites cost `0`) showing the **#1 most-common fish species** catchable at that water/biome (or a golden **Treasure Crate** icon on rare **Floating Debris** driftwood spots).
  - **Size-scaled spot refresh & off-road quality (`main.ts`, `world.ts`, `fishing.ts`):** Depleted fishing spots refresh automatically on in-game `state.time` — **biggest lakes in `~2.5–3.6 min`** (`150–215s`), **medium ponds in `~5–6.8 min`**, and **small ponds in `~7.5–10 min`** (`450–600s`). Bigger basins and waters **further from the road (`offRoad01`)** boost spot fertility (`0–2` spots), `3`-charge odds, rare/trophy fish weights, and crate quality.
- **`0★–3★` Fishing Rod star ladder:** `3`-of-a-kind combinable (`0★ Improvised Willow Rod` → `1★ Ashwood Angler Rod` → `2★ Brass-Reel River Rod` → `3★ Masterwork Bronze Rod`; works directly from Bag without equipping, or can be equipped as a flimsy pole with `1–2` base damage, zero weapon skills, and **`Luck`-only** stats `+1/+2/+4/+7`, scaling `+Luck` on `+1..+3` Chaos enchants).
  - Higher rod stars & `+1..+3` enchants widen the green Catch Bar, speed up wait and reel times, calm erratic fish darting, boost rare/fantasy fish & crate odds, and improve Terraria Bait Save chance.
- **Terraria-Style Optional Bait Booster & Treasure Baits (Confirmed):**
  - You can **always** cast unbaited (`0%` Bait Power) to catch common classic fish (or snag `River Seaweed`); carrying Bait in Bag (`12` graded variants across `13%–66%` Bait Power) auto-loads your best Bait (1-tap Bait pill cycles owned Baits or `Unbaited`), rolling Rod-reduced `%`-chance consumption per completed catch (zero loss on cancel/interrupt).
  - `Bait Power %` accelerates bite speed and scales Biome-Rare, Material-Refining, and Apex Fish odds, while **treasure-hunting baits** (`Meadow Hopper +2%`, `Winged Sun-Locust +4%`, `Cave Glowgrub +3%`, `Brass Wire-Fly +5%`, `Gilded Dragonfly +6%`, `Master Feather-Fly +8%`) gently boost Sunken Crate & Bonus Chest odds.
- **In-World Pond Waiting, Generic-Icon `346px` Reel Bar & Glowing `Tap!` Button (`#fish-pop`, `fishing.ts`, `vfx.ts`, `audio.ts`):**
  - Casting leaves the pond unobstructed with no waiting-for-bite UI box: a crisp pixel-art cork-and-crimson bobber floats and ripples until a bright golden **`"!"`** pops above the hook — **unbaited casts wait very long (`11.5–19.0s`)**, while **baited casts bite much faster (`1.45–5.0s` scaled by Bait Power & Rod tier)** (`1.32s–1.62s` bite window; missing `"!"` plays `"pshhh"` with zero bait/spot loss).
  - Tapping the pond, anywhere near screen center, or the round `62×62` glowing **`TAP!`** button (matching `#parry-qte-btn`'s size, location, golden glow, ring arc & motes) opens the **centered `346px` (`1.5×`-taller) Stardew vertical Catch Bar** directly above it (tap/hold the button or anywhere near the reel bar).
  - **Mystery reel silhouettes & Seaweed snags:** During reeling, the reel column hides the exact species and crate tier — showing only a **generic simple pixel-art fish** (for any fish *or* disguised **`River Seaweed`** snags, `4%–17%` odds higher in small shallow roadside ponds unbaited) and a **generic simple crate** (for direct crates and bonus chests). The true fish, `River Seaweed`, or crate sprite reveals only on landing!
  - **Rod-scaled Catch Bar & fight:** Better poles grant a noticeably taller green Catch Bar (**`86 / 114 / 146 / 182 px`** across `0★–3★` rods, `+9px`/enchant, up to `-20%` difficulty shrink, clamped `68–214px`) with reactive **`reel-in`/`reel-out`** SFX, happy catch jingle, and `"pshhh"` lost sound.
  - **Rare Terraria Crates (Both Modes + Vanishing Locked Chest):** (1) **Stardew Bonus Chest** spawns rarely inside the reel column (`~0.5%–8%` normal, up to `~15%` on Debris + high Treasure Bait; `2.2s` hover lock — **chest icon disappears immediately once reeled in**), AND (2) **Direct Heavy-Sinker Crate Hooks** bite rarely (`~0.1%` unbaited up to `~5%` normal / `~10%` on Debris + Treasure Bait), stacking in Bag via FIFO queues (`crate-wooden/iron/golden/abyssal`).
- **5 Disjoint `0★–3★` Fish Roles (Confirmed — ZERO cook/refine overlap):**
  - *4 Cookable Food Fishes* (`Trout`, `Carp`, `Pike`, `Eel`) cook on lit Campfires → `food-fish-0..3` (`2★` gives `+1` on `3★` cook; `3★` always yields `2×`); **`River Seaweed`** eats raw, sells `1G`, or spins `3× → 2× Coarse Thread`.
  - *2 Sell-Only Prize Fishes* (`Gilded Sun-Bream`, `Abyssal Coelacanth`), *2 Instant Consumable Buff Fishes* (`Scarab-Barbel`, `Glass-Char` — tap in Bag anywhere), *2 Hand-Held Lucky Charm Fishes* (`Sunscale Koi`, `Crypt Angler` — equip in `W1`/`W2`), and *4 Refine-Only Material Fishes* (`Ironsnout`, `Cinderbelly`, `Aether-Spine Sturgeon`, `Bronzeback` — NEVER cookable; `1×–4×` yield by star at `[REFINE]`). See [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md).
