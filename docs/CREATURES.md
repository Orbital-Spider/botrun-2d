# Botrun 2D — Creatures, Variants, Drop Table & Scraps

Read this file when adding or tuning mobs, creature variants, drop tables, farm-mob Lard yields, or Bandit scrap rates. For gear, consumables, fishes, and recipes, see [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md). For combat collision/surround/footwork rules, see [COMBAT_AND_STATS.md](COMBAT_AND_STATS.md).

## Creatures, NPCs & Drop Table

- **Drop pacing:** Wildlife and chest drop rates are restrained (`50%` reduced from early alpha). Any mob can drop a chest at low odds, and plain `Feather` also drops occasionally from weak/mid random loot pools and chests.
- **Gold & pack drop scaling:** Solo baseline wildlife drops usable/tradeable loot while **Human Bandits, Brown Bears, and Walking Toadstools** always drop Gold. Under `data/progression.ts`, **Lucky Treasure Mobs** drop `~3×` Gold & `2★–3★` Chests/Loot Bags, and `Count > 1` packs scale down per-minion item/intact-gear drop odds ($1 / \text{Count}^{0.75}$) while consolidating pack value into leader Gold drops (`[Open]` exact values/sinks).
- **`EPB` & shared 4-stat scaling *(see [WORLD_AND_PVE.md](WORLD_AND_PVE.md))*:** All NPCs and wildlife run on `stats.ts`'s `computeActorStats()` with **`3×` base HP** and rebalanced XP (`1 / Count^0.34` pack scaling, `+14%/★` mutation XP, Bandit gear XP, `0.85×` farm bunch XP, boosted Bear boss XP). Humanoids shop via virtual Gold; wildlife upgrades via `1★–3★` **Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous/Spitter*).
- **Surround rings & combat footwork *(see [COMBAT_AND_STATS.md](COMBAT_AND_STATS.md))*:** Aggroed mobs organize into StarCraft-style surround rings around the Bot and perform realistic melee duel footwork (most agile on Human Bandits); circular non-stacking exclusion cages are `[Deferred]` (disabled for now).
- **`0★–3★` corpse chests & animal loot bags:** Defeated armed enemies drop `1` **`0★–3★` Chest** (`0★ Wooden` → `1★ Ironbound` → `2★ Red & Gold` → `3★ Prismatic`, by worn gear value); defeated wildlife drops a **`0★–3★` Loot Bag** (`LOOT` tag in Bag) holding **that creature's materials/food** (Chicken → `10–20 Feathers` + rolled `Egg`/`Raw Chicken`), pulsing inside a white bubble aura with drop chime SFX & starburst VFX.
  - **Pickup & Inventory opening:** The Bot collects **100%** of loot it steps over or passes in close range (`≤ 68px` melee / `≤ 230px` bow), while active players can also sweep distant drops via `Swipe` / `Tap` (`MENU` switch `[Experiment]`). Both stack cleanly in the **Bag** and **open inside Inventory**.

| Creature / NPC | Zone & Spawn Role | Behavior & Combat Profile | Characteristic Drops |
| :---
## Retreat temperament (confirmed; initial tuning [Experiment])
- Hostiles initially engage as normal. A damaged mob receives one temperament roll per life; if its health crosses the threshold, it briefly retreats rather than attacking.
- Farm animals: 84% may retreat at 55–85% HP; wild beasts 36% at 18–42% HP; monsters ~2% at very low HP. Bosses never retreat.
- Humans: 22% may flee after virtually any damage, 42% may retreat below a variable 22–70% HP, and 36% stand their ground.
- An attempt lasts about 1.25–2.15 seconds or until roughly 108 world px from the Bot, with water-aware pathing and no map-length chase. Each life gets at most one attempt.
--- | :--- | :--- | :--- |
| **Chicken** | Meadow (`6` camp-area slots + meadow pool) | Passive small 4-dir mob; reacts within `60px` (`54–78 HP`, `1–3 dmg`, `3–5 XP`); vanishes in white feather burst | Always `10–20 Feathers`; `45%` `Raw Chicken` *(4-tier cook)*; `30%` `Egg` *(raw small HP or 4-tier `Scrambled Eggs`)* (`× DropRateMult`, cap `95%`) |
| **Farm Pig** | Meadow / Abandoned Farmsteads | Low-tier escaped herd creature | `Pork Chops` *(high-HP cooked camp food)*, **`68%` `1–2` `Lard`** *(lantern/tanning)*, `Raw Hide` |
| **Meadow Cow** | Meadow / Abandoned Farmsteads | Passive/low-tier herd creature | `Fresh Milk` *(restores EP)*, **`56%` `1–2` `Lard`**, `Raw Hide` |
| **Forest Slime** | Meadow / Forest | Low/mid creature (halved HP `111–147` & dmg `3–4`; variants also halved) | `Slime Gel` *(`10m` Haste consumable buff / Pill Shells)* |
| **Wild Boar** | Meadow / Forest | Mid creature | `Boar Tusk` *(`10m` `+5 PWR` consumable buff)*, `Lard`, `Raw Hide` |
| **Walking Toadstool** | Forest *(special)* | Weird forest mob | `Glowing Shroom Cap` *(`10m` Frenzy consumable buff)*, **Gold** |
| **Wild Wolf** | Forest wildlife | Aggressive hunter | `Wolf Meat` *(cookable camp food)* |
| **Forest Spider** | Forest wildlife | Forest creature | `Spider Silk` *(crafting material; non-consumable)* |
| **Brown Bear** | Forest mini-boss | `3×` stronger; lean vs alpha variants challenge up to ~`Lv. 10` | `Bear Fur` *(high value)*, `Lard`, **Gold**, reliable **HUD Artifact / Grace** drop source |
| **Human Bandit** | Rare road / ambush / camp encounter | Wears `EPB`-budgeted `Cloth → Leather → Metal` gear & starter weapons; agile duel footwork | **Gold**, reliable **HUD Artifact / Grace** source, worn gear (`30%–55%` intact, else material scraps) |
| **Goblin Trader + Mule** | Random camps (`5–20m`) & off-road crossings | Friendly shorter green goblin + separate pack-mule sprite; spoken English quips | Proximity `Trade` button enables Inventory **Shop drawer** (`52/30/14/4%` `0★–3★` gear odds + `LCK`) & **Sell Area** |
| **Skeleton** | Woodland / Forest / Undead | Standalone `8`-dir `96×96` undead enemy (`Cross Punch` bone strike, bone-chip death burst) | **Gold**, `Battle Scraps`, `Stone`, occasional `0★–2★` Chests |

### Creature Variants, Location Exclusives & Human Skin Variety

Visually distinct `1–2` custom PixelLab Pro Flash (`V3`, mandatory 3-candidate static gate before animating) species variants per mob act as progression milestones north along the road and into forks (`Haven Trail`, `Wild Detour`, `Warlord's Pass`, `Deep Forest`). **Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous*) can also roll on top of variants:

| Base Mob | Variant 1 *(General / Biome)* | Variant 2 *(Location-Exclusive)* | Visual Method |
| :--- | :--- | :--- | :--- |
| **Chicken** | **Barn Rooster** *(Meadow/Haven, `48×48`, russet-copper plumage, aggressive peck)* | **Speckled Hen** *(`Haven Trail`, `48×48`, warm tan/ivory speckles, guaranteed `2–3` Eggs)* | Custom PixelLab Pro Flash (`V3`) |
| **Farm Pig** | **Brood Sow** *(Meadow, `64×64`, large spotted mother pig, heavy HP, `2×` Pork + **`92%` `2–4` Lard**)* | **Feral Mudback** *(Woodland edge, `56×56`, mud-caked bristle hog, aggressive, **`78%` `2–3` Lard**)* | Custom PixelLab Pro Flash (`V3`) |
| **Meadow Cow** | **Pasture Bull** *(Grasslands/Meadow, `96×96`, massive bull, horn charge, **`82%` `2–3` Lard**)* | **Highland Cow** *(`Haven Trail`, `80×80`, shaggy ochre-cream coat, `2× Fresh Milk` + **`68%` `2–3` Lard**)* | Custom PixelLab Pro Flash (`V3`) |
| **Forest Slime** | **Bog Slime** *(Woodland/Forest, `48×48`, dark mossy olive-amber mire blob, Slow on hit)* | **Amber Ooze** *(`Wild Detour`, `48×48`, glowing honey-amber ooze, ranged spit, `2×` Gel + Gold/Bronze)* | Custom PixelLab Pro Flash (`V3`) |
| **Wild Boar** | **Ironback Boar** *(Deep Forest, `64×64`, dark charcoal + silver-grey spine ridge, Block, `2–3` Lard)* | **Warboar Tusker** *(`Warlord's Pass`, `64×64`, scarred black-russet beast, Tusk + `Metal Scraps`)* | Custom PixelLab Pro Flash (`V3`) |
| **Toadstool** | **Blightcap Shroom** *(Deep Forest, `48×48`, deep violet spotted cap, Venom burst)* | **Lantern Shroom** *(`Wild Detour`, `48×48`, warm golden glowing cap at night, extra Gold)* | Custom PixelLab Pro Flash (`V3`) |
| **Forest Spider** | **Nightfang Widow** *(Deep Forest, `64×64`, jet-charcoal + crimson markings, fast Venom, `2×` Silk)* | **Boneback Spider** *(`Warlord's Pass`, `64×64`, pale bone-striped carapace, web-slow + Silk/`Metal Scraps`)* | Custom PixelLab Pro Flash (`V3`) |
| **Wild Wolf** | **Blackfang Wolf** *(Deep Forest, `80×80`, charcoal-black coat + silver mane, pack hunter, `2×` Wolf Meat)* | **Ash Warhound** *(`Warlord's Pass`, `96×96`, scarred iron-grey hound, relentless aggro, Meat + Leather/Gold)* | Custom PixelLab Pro Flash (`V3`) |
| **Brown Bear** | **Silverback Grizzly** *(Deep Forest, `96×96`, frosted silver-grey shoulders, `2×` Bear Fur + Lard)* | **Scarred War Bear** *(`Warlord's Pass`, `96×96`, obsidian-brown apex beast, Fur + Bronze + chest odds)* | Custom PixelLab Pro Flash (`V3`) |
| **Human Bandits** | **Skin-tone variety** *(fair, warm tan, olive, sun-bronzed, deep umber — visual variety only)* | — | Per-human palette remap in `ActorSheet` |

## Bandit Gear Destruction & Material Scraps

At base Luck, **`70%` of a defeated NPC's worn equipment breaks** (`30%` intact base → `55%` cap with `LCK`) and packs into their corpse chest as material-matched scraps. Composite wooden-hafted gear (axes, hammers, spears) also yields `Wood Scraps` when destroyed:

| Material / Source | Resulting Item | Crafting & Camp Uses |
| :--- | :--- | :--- |
| **Cloth** | `Battle Scraps` (`Linen Rag`, `Bound Cloth`, `Burlap Rag`) | Refine → `Cloth Bolt` / `Coarse Thread`; campfire kindling (`5` lights cold fire) |
| **Wood** *(trees, wooden weapons, axe/hammer hafts, humanoids)* | `Wood Scraps` *(+ `Firewood` from trees & stacks)* | `0★` Wooden Arrow tip; `0★` Club/Bow/Hafts; campfire kindling |
| **Stone** *(roadside stone clusters, low-tier mobs, chests, broken `0★` shanks/hammers)* | `Stone` (`loot-stone`) | Refine → `Knapped Stone Tips` (`1★` Arrows & `0★` Shank); `0★` Stone Hammer |
| **Clean Iron / Metal** | `Metal Scraps` | Refine (`9× + Coal`) → `Iron Ingot`; `2×` alt tip for `2★` Metal Arrows |
| **Bronze** *(Bandits, Bears, Toadstools, Bronzeback fish, Red/Prismatic chests)* | `Bronze` (`loot-bronze`) | `3★` Bronze-Tipped Arrow tip & `3★` Abyss Wings |
| **Leather** | `Leather Scraps` | Refine → `Cured Leather` (`3× + Lard`) or `Leather Straps` (`2×`) |
| **Iron Ore** *(Iron Ore Veins via `#mine-pop`, Ironsnout fish, chests)* | `Raw Iron Ore` (`loot-iron-ore`, `10G/4G`) | Smelt at Forge (`6× + Coal`) → `Iron Ingot` (`48G/18G`) |
| **Gold Ore** *(Gold-Quartz Veins via `#mine-pop`, chests)* | `Raw Gold Ore` (`loot-gold-ore`, `28G/12G`) | Crush at Camp → `Gold Dust` (Gold Shots, Dragonfly Lure, Wings) |
