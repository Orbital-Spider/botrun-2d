# Botrun 2D — Creatures, Items, Loot & Recipes Catalog

Read this file when adding or tuning mobs, NPCs, drop tables, scraps, chests, gold sources, armor sets, weapons/arrows, consumable buffs, or crafting recipes. Keep under `32 KB` / `500 lines` (`< 500 chars/line`). When this catalog nears `28 KB`, split into `docs/CREATURES.md` and `docs/ITEMS.md` and update the Document Router in [BOTRUN_DESIGN.md](../BOTRUN_DESIGN.md).

## Creatures, NPCs & Drop Table

- **Drop pacing:** Wildlife and chest drop rates are restrained (`50%` reduced from early alpha). Any mob can drop a chest at low odds, and plain `Feather` also drops occasionally from weak/mid random loot pools and chests.
- **Gold drop law:** **Only Human Bandits, Brown Bears, and Walking Toadstools drop Gold** (ground coin piles with warm-white glint particles). Ordinary wildlife drops usable/tradeable loot instead (`[Open]` exact currency values and sinks).
- **Fixed species stats:** Creature stats never inflate with Bot level or stretch number; species use fixed characteristic stat ranges with natural individual variation, and `St.2+` difficulty scales through density and extra Bears/patrols.

| Creature / NPC | Zone & Spawn Role | Behavior & Combat Profile | Characteristic Drops |
| :--- | :--- | :--- | :--- |
| **Chicken** | Meadow (`6` camp-area slots + meadow pool) | Passive small 4-dir mob; reacts within `60px` (`18–26 HP`, `1–3 dmg`, `5–7 XP`); vanishes in white feather burst | Always `2–4 Feathers` *(plain crafting material)*; `45%` `Raw Chicken` *(4-tier cook)*; `30%` `Egg` *(raw small HP or 4-tier `Scrambled Eggs`)* (`× DropRateMult`, cap `95%`) |
| **Farm Pig** | Meadow wildlife | Low-tier meadow creature | `Pork Chops` *(high-HP cooked camp food)* |
| **Meadow Cow** | Meadow wildlife | Passive/low-tier meadow creature | `Fresh Milk` *(restores EP)* |
| **Forest Slime** | Meadow / Forest | Low/mid creature | `Slime Gel` *(`10m` Haste consumable buff)* |
| **Wild Boar** | Meadow / Forest | Mid creature | `Boar Tusk` *(`10m` `+5 PWR` consumable buff)* |
| **Walking Toadstool** | Forest *(special)* | Weird forest mob | `Glowing Shroom Cap` *(`10m` Frenzy consumable buff)*, **Gold** |
| **Wild Wolf** | Forest wildlife | Aggressive hunter | `Wolf Meat` *(cookable camp food)* |
| **Forest Spider** | Forest wildlife | Forest creature | `Spider Silk` |
| **Brown Bear** | Forest mini-boss | `3×` stronger; lean vs alpha variants challenge up to ~`Lv. 10` | `Bear Fur` *(high value)*, **Gold**, reliable **HUD Artifact / Grace** drop source |
| **Human Bandit** | Rare road encounter | Wears randomized Cloth gear & starter weapons; early grassland/forest stat range | **Gold**, reliable **HUD Artifact / Grace** source, worn gear (`30%–55%` intact, else material scraps) |
| **Goblin Trader + Mule** | Random camps (`5–20m`) & off-road crossings | Friendly shorter green goblin + separate pack-mule sprite; spoken English quips | Proximity `Trade` button enables Inventory **Shop drawer** (`52/30/14/4%` `0★–3★` gear odds + `LCK`) & **Sell Area** |
| **Skeleton** `[Deferred]` | Post-MVP | Awaits modular armor dressing | — |

## Bandit Gear Destruction & Material Scraps

At base Luck, **`70%` of a defeated Bandit's worn equipment breaks** (`30%` intact base, scaling with `LCK` up to a `55%` intact cap). Destroyed pieces drop raw scraps matched to the item's material and condition (never rusty unless the source item was rusty):

| Source Material / Condition | Resulting Scrap Item | Crafting & Camp Uses |
| :--- | :--- | :--- |
| **Cloth** | `Battle Scraps` (`Linen Rag Scraps`, `Bound Cloth Scraps`, `Burlap Rag Scraps`) | Campfire kindling (`5` kindling of any type lights a cold fire) |
| **Wood** | `Wood Scraps` *(splintered wood)* | `0★` arrow tip; campfire kindling |
| **Rusty Metal** *(e.g., `Rusty Shank`)* | `Rusty Metal Scraps` | `1★` arrow tip |
| **Clean Iron / Metal** | `Metal Scraps` | `2★` arrow tip (`3★` on all-Perfect workbench craft) |
| **Leather** | `Leather Scraps` | Future leather crafting / repairs |

## Chests, Relics & Consumables

- **Unopened Chests:** Stack in bag by tier (spinning 8-dir sprite, subtle sparkle particles & pulsing slot aura) until tapped while running or at camp. Yield `1` item, several, or rarely nothing (`[Open]` exact odds and pickup behavior):
  - **Wooden** *(common; tiny lucky chance at rare items/relics)* → **Red and Gold** *(mid)* → **Prismatic** *(rare; reliable HUD Artifact & `Grace` source)*.
- **HUD Artifacts & Grace Feathers:** `Gold Shots Relic` (`Gold Shots`), `Golden Flask` (`Golden Potion`), and `Divine Rescue Seal` (`Divine Rescue`) plus stackable `Grace Feather` (`+1 Grace` when tapped in bag; duplicates of unlocked artifacts sell to the Trader) drop reliably from Brown Bears, Human Bandits, and Prismatic chests, with a tiny lucky chance from any mob (even `Lv. 1` pigs), Wooden/Red chests, and Trader `MISC` stock.
- **Food, Drinks & Buffs:**
  - *Raw → Campfire-cooked (`0★ Lukewarm` / `1★ Charred` / `2★ Savory` / `3★ Golden Feast`, or Burned):* `Wolf Meat`, `Pork Chops`, `Raw Chicken`, and `Egg` → `Scrambled Eggs` (`Egg` is also edible raw for small HP).
  - *EP Drink:* `Fresh Milk`.
  - *`10m` (`600s`, refresh on reuse) Consumable Buffs:* `Slime Gel` (Haste), `Boar Tusk` (`+5 PWR`), `Glowing Shroom Cap` (Frenzy).

## Equipment Grades, Weapons & Cloth Progression (`0★–3★`)

- **Armor rules:** `10` equipment slots (`head`, `shoulders`, `chest`, `gloves`, `pants`, `boots`, `back`, `wings`, `weapon1`, `weapon2` — note PixelLab `character_equipment` calls map `chest/gloves/pants/boots` to `top/hands/bottoms/shoes`). **No physical/magical resists and no durability** — armor adds HP, EP, and Stat bonuses only.
- **Grades & star combine:** Low = **Cloth** *(in game, IDs `cloth-{head|shoulders|chest|hands|pants|boots}-{0..3}`, space-separated display names)*, Mid = **Leather** `[Deferred]`, High = **Metal** `[Deferred]`. `3` matching copies at the same star (bag and/or equipped) combine into `1` next-star piece up to **`3★`** (`5★` `[Deferred]`), upgrading stats (`[Open]` step sizes), `32×32` icon, and worn sprite (`0★` partial → `1★` full → `2★` thick → `3★` thick padded):

| Cloth Slot (`id` key) | `0★` Base | `1★` | `2★` | `3★` |
| :--- | :--- | :--- | :--- | :--- |
| **Head** (`head`) | `Cloth Cap` | `Cloth Helmet` | `Thick Cloth Helmet` | `Thick Padded Cloth Helmet` |
| **Shoulders** (`shoulders`) | `Cloth Covers` | `Cloth Guards` | `Thick Cloth Guards` | `Thick Padded Cloth Guards` |
| **Chest** (`chest`) | `Cloth Shirt` | `Cloth Tunic` | `Thick Cloth Tunic` | `Thick Padded Cloth Tunic` |
| **Hands** (`hands` → `gloves`) | `Cloth Wraps` | `Cloth Gloves` | `Thick Cloth Gloves` | `Thick Padded Cloth Gloves` |
| **Legs** (`pants`) | `Cloth Shorts` | `Cloth Pants` | `Thick Cloth Pants` | `Thick Padded Cloth Pants` |
| **Feet** (`boots`) | `Cloth Straps` | `Cloth Shoes` | `Thick Cloth Shoes` | `Thick Padded Cloth Shoes` |

- **Weapons & Arrows (`game/experiment/data/items.ts` & `data/loot.ts`):**
  - *1H Melee (`9`, dual-wieldable across `W1`/`W2`):* Clubs/blunt (`Wooden Club`, `Reinforced Club`, `Stone Hammer`, `Spiked Mace`) → `Crushing Blow` (`60 EP`, `6s` CD, AoE slam); blades/shanks (`Rusty Shank`, `Iron Dagger`) → `Flurry Stab` (`42 EP`, `4s` CD, burst + `3s` Haste); heavy blades/polearms (`Iron Hatchet`, `Shortsword`, `Iron Trident`) → `Whirlwind Cleave` (`54 EP`, `5s` CD, AoE sweep). *(`Power Strike` `kind: "strike"` VFX is built and reserved.)*
  - *2H Bows (`4`, `twoHanded`):* `0★ Short Bow` → `1★ Recurve Bow` → `2★ Hunting Bow` → `3★ Reinforced Longbow` (3-of-a-kind combine; final `1★–3★` naming `[Open]`). Grants `W1` `Piercing Shot` (`48 EP`, `4.5s` CD, `155px`) + `W2` `Shot` (`0 EP`, `122px`).
  - *Arrows (`4`, `0★–3★`):* `Wooden Arrow (+2)`, `Rusty Arrow (+4)`, `Iron Arrow (+7)`, `Masterwork Arrow (+10)` — stackable ammo sorting after weapons in `Weapons` tab (never 3-of-a-kind combines).

## Camp Workbench Recipes (`game/experiment/crafting.ts`)

| Output (Yield) | Ingredients (per `1×` batch; supports `1× / 2× / 4×`) | Base Star & Marks (`× batch`, non-overlapping) | Quality Rules |
| :--- | :--- | :--- | :--- |
| **Arrow Bundle** (`5` arrows) | `1× Firewood` *(shaft; future variants planned)* + `1× Scrap` *(tip)* + `4× Feathers` | `Wood Scraps → 0★` (`3`); `Rusty Metal Scraps → 1★` (`4`); `Metal Scraps → 2★` (`5`) | `0 Miss` = `5 × batch` arrows; `-1` arrow per `Miss`; **all Perfect** adds `+1★` (max `3★`) |
