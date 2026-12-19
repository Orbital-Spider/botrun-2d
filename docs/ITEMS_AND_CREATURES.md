# Botrun 2D — Creatures, Items, Loot & Recipes Catalog

Read this file when adding or tuning mobs, NPCs, drop tables, scraps, chests, gold sources, armor sets, weapons/arrows, consumable buffs, or crafting recipes. Keep under `32 KB` / `500 lines` (`< 500 chars/line`). When this catalog nears `28 KB`, split into `docs/CREATURES.md` and `docs/ITEMS.md` and update the Document Router in [BOTRUN_DESIGN.md](../BOTRUN_DESIGN.md).

## Creatures, NPCs & Drop Table

- **Drop pacing:** Wildlife and chest drop rates are restrained (`50%` reduced from early alpha). Any mob can drop a chest at low odds, and plain `Feather` also drops occasionally from weak/mid random loot pools and chests.
- **Gold & pack drop scaling:** Solo baseline wildlife drops usable/tradeable loot while **Human Bandits, Brown Bears, and Walking Toadstools** always drop Gold. Under the live `EPB` spawner (`data/progression.ts`), **Lucky Treasure Mobs** also drop `~3×` Gold & `2★–3★` Chests/Loot Bags, and `Count > 1` packs scale down per-minion item/intact-gear drop odds ($1 / \text{Count}^{0.75}$) while consolidating pack value into leader Gold drops (`[Open]` exact values/sinks).
- **`EPB` & shared 4-stat creature scaling *(see [docs/WORLD_AND_PVE.md](WORLD_AND_PVE.md))*:** All NPCs and wildlife run on `stats.ts`'s `computeActorStats()` (`Level` + `+3 SP` across `PWR/SPD/ENR/LCK` atop baseline species ranges below); humanoids shop via virtual Gold (casting `~0.6s`-telegraphed weapon specials at `1.85×` EP cost with a `≤ 3` horde cast cap), and wildlife upgrades via `1★–3★` **Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous/Spitter*).
- **`0★–3★` corpse chests & animal loot bags:** Defeated armed enemies drop `1` **`0★–3★` Chest** (`0★ Wooden` → `1★ Ironbound` → `2★ Red & Gold` → `3★ Prismatic`, by worn gear value); defeated wildlife drops a **`0★–3★` Loot Bag** (`LOOT` tag in Bag) holding **that creature's materials/food** (Chicken → `10–20 Feathers` + rolled `Egg`/`Raw Chicken`), pulsing inside a white bubble aura with drop chime SFX & starburst VFX.
  - **Pickup & Inventory opening:** The Bot collects **100%** of loot it steps over or passes in close range (`≤ 68px` melee / `≤ 230px` bow), while active players can also sweep distant drops via `Swipe` / `Tap` (`MENU` switch `[Experiment]`). Both stack cleanly in the **Bag** and **open inside Inventory**.

| Creature / NPC | Zone & Spawn Role | Behavior & Combat Profile | Characteristic Drops |
| :--- | :--- | :--- | :--- |
| **Chicken** | Meadow (`6` camp-area slots + meadow pool) | Passive small 4-dir mob; reacts within `60px` (`18–26 HP`, `1–3 dmg`, `5–7 XP`); vanishes in white feather burst | Always `10–20 Feathers` *(plain crafting material)*; `45%` `Raw Chicken` *(4-tier cook)*; `30%` `Egg` *(raw small HP or 4-tier `Scrambled Eggs`)* (`× DropRateMult`, cap `95%`) |
| **Farm Pig** | Meadow wildlife | Low-tier meadow creature | `Pork Chops` *(high-HP cooked camp food)*, `Lard` *(lantern fuel)* |
| **Meadow Cow** | Meadow wildlife | Passive/low-tier meadow creature | `Fresh Milk` *(restores EP)*, `Lard` *(lantern fuel)* |
| **Forest Slime** | Meadow / Forest | Low/mid creature | `Slime Gel` *(`10m` Haste consumable buff)* |
| **Wild Boar** | Meadow / Forest | Mid creature | `Boar Tusk` *(`10m` `+5 PWR` consumable buff)*, `Lard` *(lantern fuel)* |
| **Walking Toadstool** | Forest *(special)* | Weird forest mob | `Glowing Shroom Cap` *(`10m` Frenzy consumable buff)*, **Gold** |
| **Wild Wolf** | Forest wildlife | Aggressive hunter | `Wolf Meat` *(cookable camp food)* |
| **Forest Spider** | Forest wildlife | Forest creature | `Spider Silk` *(crafting material; non-consumable)* |
| **Brown Bear** | Forest mini-boss | `3×` stronger; lean vs alpha variants challenge up to ~`Lv. 10` | `Bear Fur` *(high value)*, `Lard` *(lantern fuel)*, **Gold**, reliable **HUD Artifact / Grace** drop source |
| **Human Bandit** | Rare road encounter | Wears `EPB`-budgeted `Cloth → Leather → Metal` gear & starter weapons; early-to-mid stat range | **Gold**, reliable **HUD Artifact / Grace** source, worn gear (`30%–55%` intact, else material scraps) |
| **Goblin Trader + Mule** | Random camps (`5–20m`) & off-road crossings | Friendly shorter green goblin + separate pack-mule sprite; spoken English quips | Proximity `Trade` button enables Inventory **Shop drawer** (`52/30/14/4%` `0★–3★` gear odds + `LCK`) & **Sell Area** |
| **Skeleton** | Woodland / Forest / Undead | Standalone `8`-dir `96×96` undead enemy (`Cross Punch` bone strike, bone-chip death burst; pre-dressed equipped Skeleton variants `[Deferred]`) | **Gold**, `Battle Scraps`, `Stone`, occasional `0★–2★` Chests |

### Creature Variants, Location Exclusives & Human Skin Variety

Visually distinct `1–2` custom PixelLab Pro Flash (`V3`, no legacy models; mandatory 3-candidate static gate before animating) species variants per mob — acting as visible progression milestones as the player runs further north and into forks (`Haven Trail`, `Wild Detour`, `Warlord's Pass`, `Deep Forest`). Each variant has its own grounded natural strength band above its base species, and **Mutations** (*Alpha*, *Rabid*, *Hardened*, *Venomous*) can also roll on top of variants:

| Base Mob | Variant 1 *(General / Biome)* | Variant 2 *(Location-Exclusive)* | Visual Method |
| :--- | :--- | :--- | :--- |
| **Chicken** | **Barn Rooster** *(Meadow/Haven, `48×48`, russet-copper plumage, aggressive peck)* | **Speckled Hen** *(`Haven Trail`, `48×48`, warm tan/ivory speckles, guaranteed `2–3` Eggs)* | Custom PixelLab Pro Flash (`V3`) |
| **Farm Pig** | **Brood Sow** *(Meadow, `64×64`, large muddy-spotted mother pig, heavy HP, `2×` Pork + `2–3` Lard)* | **Feral Mudback** *(Woodland edge, `56×56`, dark mud-caked bristle hog, aggressive)* | Custom PixelLab Pro Flash (`V3`) |
| **Meadow Cow** | **Pasture Bull** *(Grasslands/Meadow, `96×96`, massive charcoal-chestnut bull, horn charge)* | **Highland Cow** *(`Haven Trail`, `80×80`, shaggy ochre-cream coat, `2× Fresh Milk`)* | Custom PixelLab Pro Flash (`V3`) |
| **Forest Slime** | **Bog Slime** *(Woodland/Forest, `48×48`, dark mossy olive-amber mire blob, Slow on hit)* | **Amber Ooze** *(`Wild Detour`, `48×48`, glowing honey-amber ooze, ranged spit, `2×` Gel + Gold/Bronze)* | Custom PixelLab Pro Flash (`V3`) |
| **Wild Boar** | **Ironback Boar** *(Deep Forest, `64×64`, dark charcoal + pale silver-grey spine ridge, Block, `2–3` Lard)* | **Warboar Tusker** *(`Warlord's Pass`, `64×64`, scarred black-russet beast, huge tusks, Tusk + `Metal Scraps`)* | Custom PixelLab Pro Flash (`V3`) |
| **Toadstool** | **Blightcap Shroom** *(Deep Forest, `48×48`, deep violet spotted cap, Venom burst)* | **Lantern Shroom** *(`Wild Detour`, `48×48`, warm golden glowing cap at night, extra Gold)* | Custom PixelLab Pro Flash (`V3`) |
| **Forest Spider** | **Nightfang Widow** *(Deep Forest, `64×64`, jet-charcoal + crimson abdomen markings, fast Venom, `2×` Silk)* | **Boneback Spider** *(`Warlord's Pass`, `64×64`, pale bone-striped carapace, web-slow + Silk/`Metal Scraps`)* | Custom PixelLab Pro Flash (`V3`) |
| **Wild Wolf** | **Blackfang Wolf** *(Deep Forest, `80×80`, charcoal-black coat + silver mane ridge, pack hunter, `2×` Wolf Meat)* | **Ash Warhound** *(`Warlord's Pass`, `96×96`, scarred iron-grey/russet hound, relentless aggro, Meat + Leather/Gold)* | Custom PixelLab Pro Flash (`V3`) |
| **Brown Bear** | **Silverback Grizzly** *(Deep Forest, `96×96`, frosted silver-grey shoulders, `2×` Bear Fur + Lard)* | **Scarred War Bear** *(`Warlord's Pass`, `96×96`, dark obsidian-brown apex beast, Fur + Bronze + high chest odds)* | Custom PixelLab Pro Flash (`V3`) |
| **Human Bandits** | **Skin-tone variety** *(fair, warm tan, olive, sun-bronzed, deep umber — visual variety only, zero stat change)* | — | Per-human palette remap in `ActorSheet` |

## Bandit Gear Destruction & Material Scraps

At base Luck, **`70%` of a defeated NPC's worn equipment breaks** (`30%` intact base → `55%` cap with `LCK`) and packs into their corpse chest as material-matched scraps. Composite wooden-hafted gear (axes, hammers, spears) also yields `Wood Scraps` when destroyed:

| Material / Source | Resulting Item | Crafting & Camp Uses |
| :--- | :--- | :--- |
| **Cloth** | `Battle Scraps` (`Linen Rag`, `Bound Cloth`, `Burlap Rag`) | Campfire kindling (`5` kindling lights a cold fire) |
| **Wood** *(tree woodcutting minigame, wooden weapons, axe/hammer hafts, humanoids, wood mobs)* | `Wood Scraps` *(+ `Firewood` from trees & firewood stacks)* | `0★` Wooden Arrow tip; campfire kindling |
| **Stone** *(roadside small stone clusters, low-tier mobs/animals, chests, broken `0★` shanks/stone hammers — replaces retired `Rusty Metal Scraps`)* | `Stone` (`loot-stone`) | `1★` Stone-Tipped Arrow tip |
| **Clean Iron / Metal** | `Metal Scraps` | `2★` Metal-Tipped Arrow tip |
| **Bronze** *(low-chance drop from Bandits, Bears, Toadstools & Red/Prismatic chests; Bronze gear `[Deferred]`)* | `Bronze` (`loot-bronze`) | `3★` Bronze-Tipped Arrow tip |
| **Leather** | `Leather Scraps` | Future leather crafting / repairs |
| **Iron Ore** *(Iron Ore Veins via `#mine-pop`, chests)* | `Raw Iron Ore` (`loot-iron-ore`, `10G/4G`) | Trade value & Slice 10 Camp Workbench forging |
| **Gold Ore** *(Gold-Quartz Veins via `#mine-pop`, chests)* | `Raw Gold Ore` (`loot-gold-ore`, `28G/12G`) | High trade value & Slice 10 Camp Workbench forging |

## Chests, Relics & Consumables

- **Unopened Chests & Loot Bags (`0★–3★`, `≤ 8` stacked Bag slots via external FIFO queues):** Stack in Bag by container type and star tier (protected from `Mark Sell` Auto-Sell) until tapped inside **Inventory** while running or at camp:
  - **Armed-Enemy Chests (`0★–3★`):** **`0★` Wooden Chest** → **`1★` Ironbound Chest** → **`2★` Red & Gold Chest** → **`3★` Prismatic Chest** *(tiered by worn gear gold value; reliable HUD Artifact & `Grace` source)*.
  - **Wildlife Loot Bags (`0★–3★`, `LOOT` tag):** **`0★` Forager Loot Bag** → **`1★` Hunter Loot Bag** → **`2★` Prime Loot Bag** → **`3★` Alpha Loot Bag**, queuing each killed creature's guaranteed signature materials/food (+ Bear/Toadstool Gold).
- **Improvised Lantern & `Lard` Fuel (`32×32`, 3-candidate PixelLab gate):**
  - **Improvised Lantern (`60G` at Goblin Trader, rare loot/chest drop):** Sits in Bag (warm subtle gold radial gradient slot BG + auto-pausing tutorial popup on first acquisition) and emits a `2×`-brighter, **`2×`-wider (`276..392 px` across `0..3` Trader radius tiers)** soft distance-fading warm light sphere around the Bot at night.
  - **Lighting & Fuel:** Auto-lights mid-evening (spending **`1` Kindling / `Wood Scraps`** to ignite the wick/candle), then passively burns **`Lard`** *(dropped by Pig, Boar, Bear, Cow)* at a reasonable rate while lit at night; **pauses Lard burn while resting beside a lit campfire**.
  - **Trader Upgrades (like `FLASK`):** Separate **Light Radius** upgrades *(modest radius increase, also increases Lard burn rate)* and **Fuel Efficiency** upgrades *(reduces Lard burn rate to offset radius upgrades)* (`[Open]` upgrade tier count & prices).
- **Consumable `Gold Shots`, HUD Relics, Grace Feathers & Chaos Gems:**
  - **`Gold Shots` (`loot-gold-shot`, Combat Consumable; legacy `"HUD Artifact"` relic removed):** Sold in **`×5` packs for `20G`** (`4G/shot`, sells for `2G`) by Goblin Trader (`MISC`) and dropped in multi-shot stacks (`2–4` mobs, `3–5` bandits / Iron chests, `4–7` Red chests, `5–10` bosses & Prismatic chests — never `1`).
    - Auto-pausing tutorial on first acquisition; toggling `#btn-goldshot` spends `1` shot per hit for **`2×` damage** across melee, arrows, and skills (auto-disables at `0`).
  - **HUD Relics & Grace:** `Golden Flask` (`Golden Potion`) and `Divine Rescue Seal` (`Divine Rescue`) plus stackable `Grace Feather` (`+1 Grace` when tapped in bag; duplicate unlocked relics sell to Trader) drop reliably from Brown Bears, Human Bandits, and Prismatic chests (tiny lucky chance from any mob, Wooden/Red chests, and Trader `MISC`).
  - **`Chaos Gem` (`loot-chaos-gem.png`, `+1` to `+3` Enchanting):** Enchants any armor or weapon up to **`+3`**; rising fail odds **consume the gem and reset enchants to `+0`**.
    - Renders with owner-picked **Abyssal Vortex** shader (`alpha < 0.45` discard, crimson-violet-gold plasma swirl, crystal sheen, rising ember-violet sparks & breathing aura); `+1..+3` enchants add escalating **particles, shader & glow** per piece.
    - **Chest & Mob drops:** **All chests (`0★–3★`)** roll Chaos Gems with rarity-increasing odds (`2% / 5.5% / 14% / 32%` × Luck across `Wooden / Iron / Red / Prismatic`, roadside, and bandit corpse chests); **tougher mob loot bags** scale smoothly with foe strength (species potency, V2/V3 variants, `1★–3★` mutations, danger/elite; weak unmutated critters stay `0%`).
    - **Boss drops:** **Bosses** always drop **`1–3` Chaos Gems** (guaranteed `≥ 1`, max `3`, randomly rolled with higher `2`/`3` odds on tougher bosses).
- **Food (`3.0s` Channeled Eat → `3.0s` `Food Regen` + `3★` `Well Fed`), Drinks & `10m` Buffs:**
  - **Eating channel & `3.0s` `Food Regen` buff (replaces instant flat HP):** Eating any food at Camp channels for **`3.0s`** with continuous rapid crunch SFX (`~0.26s` cadence + finish swallow), **locking movement** while eating (tapping again cancels eating & unlocks movement; damage also cancels free), and applies a **`3.0s` `Food Regen` (`food_regen`) buff** (`+HP/s` and/or `+EP/s` varying by food family & star tier `[Open]` exact tuning):
    - *`Pork Chops` (`Raw` → `0★–3★`):* Heavy HP-focused regen (`~90–95%` HP/s, small EP/s on `2★–3★`).
    - *`Wolf Meat` (`Raw` → `0★–3★`):* Balanced hunter steak (strong HP/s + steady EP/s stamina recovery).
    - *`Raw Chicken` → Roast Chicken (`0★–3★`):* Light agile roast (moderate HP/s + brisk EP/s recovery).
    - *`Egg` → `Scrambled Eggs` (`Raw` → `0★–3★`):* EP-rich meal (modest HP/s + high EP/s focus for skill-heavy builds).
  - **`Well Fed` buff (`3★` Golden Feast foods only):** Completing any **`3★` cooked food** also grants a separate **`Well Fed` (`well_fed`) buff** (**`+10% Max HP`** + sustained bonus passive `HPregen`/`EPregen`, distinct from and stacking with the `3.0s` `Food Regen` burst; `[Open]` exact duration, e.g. `10m`).
  - *EP Drink:* `Fresh Milk` (Camp-only EP recovery).
  - *`10m` (`600s`, refresh on reuse) Consumable Buffs:* `Slime Gel` (Haste), `Boar Tusk` (`+5 PWR`), `Glowing Shroom Cap` (Frenzy).

## Equipment Grades, Weapons & Cloth Progression (`0★–3★`)

- **Armor rules:** `10` equipment slots (`head`, `shoulders`, `chest`, `gloves`, `pants`, `boots`, `back`, `wings`, `weapon1`, `weapon2` — PixelLab `character_equipment` maps `chest/gloves/pants/boots` to `top/hands/bottoms/shoes`; **`back`** Cloaks/Capes/Quivers/Packs & **`wings`** trophies land in `Slice 10`). **No physical/magical resists and no durability** — armor adds HP, EP, and Stat bonuses only.
- **Grades & star combine:** Low = **Cloth** *(IDs `cloth-{slot}-{0..3}`)*, Mid = **Leather** *(IDs `leather-{slot}-{0..3}`)*, High = **Metal** *(IDs `metal-{slot}-{0..3}`)*. `3` matching copies at the same star & enchant combine into `1` next-star piece up to **`3★`** (`5★` `[Deferred — Post-Great-Plan]`), upgrading stats (`[Open]` step sizes), `32×32` icon, and worn sprite (`0★` partial → `1★` full → `2★` thick → `3★` master-fitted):

| Cloth Slot (`id` key) | `0★` Base | `1★` | `2★` | `3★` |
| :--- | :--- | :--- | :--- | :--- |
| **Head** (`head`) | `Cloth Cap` | `Cloth Helmet` | `Thick Cloth Helmet` | `Thick Padded Cloth Helmet` |
| **Shoulders** (`shoulders`) | `Cloth Covers` | `Cloth Guards` | `Thick Cloth Guards` | `Thick Padded Cloth Guards` |
| **Chest** (`chest`) | `Cloth Shirt` | `Cloth Tunic` | `Thick Cloth Tunic` | `Thick Padded Cloth Tunic` |
| **Hands** (`hands` → `gloves`) | `Cloth Wraps` | `Cloth Gloves` | `Thick Cloth Gloves` | `Thick Padded Cloth Gloves` |
| **Legs** (`pants`) | `Cloth Shorts` | `Cloth Pants` | `Thick Cloth Pants` | `Thick Padded Cloth Pants` |
| **Feet** (`boots`) | `Cloth Straps` | `Cloth Shoes` | `Thick Cloth Shoes` | `Thick Padded Cloth Shoes` |

- **Mid-Grade Leather & High-Grade Metal Progression (`0★–3★`, live in Slice 8):** Confirmed `0★` partial (`0★` Leather uses warm medium saddle-brown; `3★` Leather uses sleek charcoal-black hide + muted brass studs; `3★` Metal uses desaturated steel + antique bronze with zero red) → `1★` full → `2★` thick reinforced → `3★` master-fitted ladders (`48` worn `2592×768` sheets + `48` `32×32` icons).

| Leather Slot | `0★` Improvised / Partial | `1★` Basic Full Cover | `2★` Thick Reinforced | `3★` Fitted Pro Armor |
| :--- | :--- | :--- | :--- | :--- |
| **Head** (`head`) | `Simple Leather Cap` *(scalp cap, ears/neck bare)* | `Stitched Leather Cap` *(full coif)* | `Boiled Leather Helm` *(cheek flaps)* | `Studded Ranger Hood` *(assassin hood + face shield)* |
| **Shoulders** (`shoulders`) | `Scrap Hide Pads` *(cord-tied patches)* | `Leather Pauldrons` *(stitched cups)* | `Layered Hide Guards` *(thick plates)* | `Studded Leather Spaulders` *(molded + brass rivets)* |
| **Chest** (`chest`) | `Patchwork Hide Vest` *(bare arms/gaps)* | `Leather Jerkin` *(clean full torso)* | `Boiled Cuirass Jerkin` *(strapped sleeves)* | `Studded Brigandine Coat` *(fitted dark hide + brass studs)* |
| **Hands** (`hands`) | `Hide Wrist Straps` *(fingers bare)* | `Leather Gloves` *(full stitched)* | `Thick Hunting Gauntlets` *(heavy cuffs)* | `Studded Leather Vambraces` *(riveted forearm + glove)* |
| **Legs** (`pants`) | `Rawhide Half-Chaps` *(shins bare)* | `Leather Breeches` *(full trousers)* | `Reinforced Riding Pants` *(knee pads)* | `Studded Cuisse Breeches` *(riveted thigh & knee plates)* |
| **Feet** (`boots`) | `Tied Hide Sandals` *(scrappy thongs)* | `Leather Boots` *(clean ankle-high)* | `Strapped Marcher Boots` *(buckled calf)* | `Studded Ranger Boots` *(fitted knee-high + metal caps)* |

| Metal Slot | `0★` Salvaged / Strapped | `1★` Basic Militia Iron | `2★` Heavy Forged Steel | `3★` Masterwork Knight Plate |
| :--- | :--- | :--- | :--- | :--- |
| **Head** (`head`) | `Dented Iron Pot-Cap` *(ears/neck bare)* | `Iron Nasal Helm` *(open conical)* | `Forged Barbute Helm` *(steel cheek guards)* | `Trimmed Knight Helm` *(fitted steel + bronze trim)* |
| **Shoulders** (`shoulders`) | `Strapped Iron Scraps` *(buckled plates)* | `Iron Shoulder Cups` *(clean forged)* | `Heavy Steel Pauldrons` *(segmented)* | `Fluted Knight Pauldrons` *(articulated + bronze edge)* |
| **Chest** (`chest`) | `Scrap-Plate Harness` *(strapped iron)* | `Iron & Mail Hauberk` *(short-sleeve)* | `Forged Steel Breastplate` *(cuirass + mail)* | `Masterwork Knight Plate` *(fitted cuirass/tassets + bronze)* |
| **Hands** (`hands`) | `Iron Knuckle Splints` *(fingers bare)* | `Iron-Backed Mittens` *(basic mail/iron)* | `Steel Splint Gauntlets` *(plated cuffs)* | `Articulated Knight Gauntlets` *(full plate + bronze trim)* |
| **Legs** (`pants`) | `Scrap-Iron Breeches` *(strapped thigh & knee plates)* | `Iron Mail Chausses` *(basic leg mail)* | `Forged Steel Greaves` *(thigh & shin plate)* | `Full Knight Leg-Plate` *(cuisses, poleyns & greaves)* |
| **Feet** (`boots`) | `Iron-Shod Clogs` *(strapped toe plates)* | `Iron-Capped Sabatons` *(basic iron boots)* | `Heavy Steel Sabatons` *(segmented foot)* | `Knight Plate Sabatons` *(articulated steel + bronze)* |

- **Weapons & Arrows (`game/experiment/data/items.ts` & `data/loot.ts`):**
  - *1H Melee (`24` items, dual-wieldable across `W1`/`W2`, **single-target basic attacks**, full **`0★ → 3★` combine chains** `weapon-{club|shank|hammer|mace|axe|sword}-{0..3}`):*
    - Clubs/blunt (`Wooden Club`..`Heavy Ironbound Club`, `Stone Hammer`..`Forged War Hammer`, `Spiked Mace`..`Tempered War Mace`) → single-target basic attacks + `Crushing Blow` (`60 EP`, `6s` CD, AoE slam).
    - Light blades (`Rusty Shank`..`Fine Stiletto`) → single-target basic attacks + `Flurry Stab` (`42 EP`, `4s` CD, burst + `3s` Haste); heavy 1H blades (`Iron Hatchet`..`Tempered Battle Axe`, `Shortsword`..`Tempered Knight Sword`) → single-target basic attacks + `Whirlwind Cleave` (`54 EP`, `5s` CD, AoE sweep; `Power Strike` VFX reserved).
  - *No-Star Utility Tools (`2`, `noStar: true`, `1H`, `+2 PWR`):* `Woodcutter's Hatchet` (`weapon-hatchet`, unlocks Tree Woodcutting) & `Miner's Pickaxe` (`weapon-pickaxe`, `Crushing Blow`, `14G/5G` in Trader `MISC` or pulled from `prop-pickaxe-rock`, unlocks Ore Mining; excluded from combat `WEAPON` shop/chest rolls).
  - *2H Melee Polearms (`4`, `twoHanded`, `basicAttackAoe: true`, `weapon-spear-{0..3}`):* `0★ Iron Trident` → `1★ Barbed Trident` → `2★ Steel War Trident` → `3★ Champion Trident` (locks `W2`, upgrades basics to **AoE Cleave** + `W1` `Whirlwind Cleave`; `32×32` inventory icons + `64×64` Slice 7 3D weapon sprites).
  - *2H Bows (`4`, `twoHanded`, `basicAttackAoe: false`):* `0★ Short Bow` → `1★ Recurve Bow` → `2★ Hunting Bow` → `3★ Reinforced Longbow` (`3`-of-a-kind combine; `32×32` inventory icons + `48×48` (`0★–2★`) / `64×64` (`3★` Longbow) **empty-string draw clips** where the engine renders the equipped arrow tier on the string). **Single-target** `W2` `Shot` (`0 EP`, `122px`) + `W1` `Piercing Shot` (`48 EP`, `4.5s` CD, `155px` line).
  - *Arrows (`0★–3★` + same-star **Masterwork**):* `0★` **Wood-Tipped Arrow** (`+2`, MW `+4`), `1★` **Stone-Tipped Arrow** (`+4`, MW `+6`), `2★` **Metal-Tipped Arrow** (`+7`, MW `+9`), `3★` **Bronze-Tipped Arrow** (`+10`, MW `+13`). Workbench **all-Perfect** crafts a **Masterwork** version (`ammo-arrow-mw-0..3`) at the *same* star (golden name + `MW` tag + bonus damage); stackable in `Weapons` tab, highest-damage loaded first, never combines.
  - *`0★–3★` Fishing Rods & Biome Fish (`Slice 11`):* `3`-of-a-kind combinable rods (`0★ Willow` → `1★ Ashwood` → `2★ Brass-Reel` → `3★ Masterwork Bronze`) unlocking Stardew Valley-style fishing & campfire-cookable biome fish ([CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md)).

## Camp Workbench Recipes (`game/experiment/crafting.ts`)

| Output (Yield) | Ingredients (per `1×` batch; supports `1× / 2× / 4×`) | Tip Material → Fixed Star (`Marks × batch`) | Quality Rules |
| :--- | :--- | :--- | :--- |
| **Arrow Bundle** (`5` base arrows) | `1× Firewood` *(shaft)* + `1× Tip Material` + `4× Feathers` | `Wood Scraps → 0★` (`3`); `Stone → 1★` (`4`); `Metal Scraps → 2★` (`5`); `Bronze → 3★` (`6`) | `-1` arrow per `Miss`; doing well (`0 Miss`) adds **bonus arrows**; **all Perfect** crafts same-star **Masterwork** arrows (colored name + extra damage, star unchanged) |

### Material Refining, Workbench Expansion & `Back`/`Wings` *(Live in Slice 10)*

See [CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md) for Forge Camps, `Coal`, and bite-sized refining/crafting UX:
- **Volumetric 3D `Back` & `Wings` Slots (Simultaneous Wear):**
  - *Capes (`Back`):* Collar-pinned, tight-cropped volumetric `8×3` Verlet cloth (inner lining + side/bottom hems) across WoW lengths (`25/36/46/60px`, `3★` ground-dragging). `0★` simple capes are craftable; `2★–3★` Grand Capes come from Bosses & `3★`/Event chests (never ordinary Trader stock).
  - *Wings (`Wings`):* Wide-spaced volumetric `5`-plane flapping Wings (`0★–1★` scaled up) sitting beneath `Back` gear (`+8/+15/+24/+34` Move Speed), scaling flap rate with velocity + 1:1 synced feathered flap SFX. `2★–3★` Wings levitate the Bot in frozen mid-flight run poses (`col 3` glide / `col 1` fast dash) with a `2`-color fog-carving glow (**Gold** Seraph / **Cyan-Violet** Abyss & Astral) and subtle wind-glide SFX.
  - *Enchanted Gear Trails (`+1..+3`):* All enchanted Weapons, Wingtips, Cape hems, Quivers/Packs & Armor emit colored particle wakes (`+1` Cyan, `+2` Violet-Magenta, `+3` Abyssal Crimson/Violet/Gold) that grow denser & longer with each `+` tier.
  - *Wing Crafting & Drops:* Craftable `0★–3★` (`Chaos Gems`, `Grace Feathers` from Bag or `Grace` pool, `Sacred Essence`, `Aether Quartz`, `Gold Dust`, `Feathers`; smaller wings cheaper than `2★–3★`); also drop from **Bosses** (high chance; low-lvl bosses favor `0★–1★`, high-lvl favor `2★–3★`) and **theme-matched Rare Monsters** (Golden/Mutated/Leaders: `Abyss` dark/undead, `Astral` arcane/frost, `Seraph` radiant/champions).
  - *Quivers & Packs (`Back`):* Chunky 4-slice 3D Magical Quivers (`200/320/460/650` arrows outside Bag + `15–35%` Arrow Saver) and Traveler Packs (`+25..+85` Bag slots + `+1/+2` gather/mine yield).
- **Crushable-Pill `Gold Shots` & 3-Tier Crafting Matrix (Confirmed):**
  - *`Gold Shots` (`×15`, Perfect `×18`):* `Gold Dust` + `Sacred Essence` + `Brittle Pill Shells` *(baked `Slime Gel`)*.
  - *`0★` Armor:* Cloth = `Cloth Bolt + Coarse Thread`; Leather = `Cured Leather + Spun Silk Cord`; Metal *(Forge + `Coal`)* = `Iron Ingot + Leather Straps`.
- **Herbalism & Herb Alchemy (`[Deferred]`):** Put on the backburner.

## Offhands, Weapon Families & Elemental Arsenal *(Slices 12, 16 & 17)*

Scheduled in [GREAT_PLAN_SLICED.md](GREAT_PLAN_SLICED.md) (`Slice 12` Shields & Elemental Staffs, `Slice 16` Expanded Melee/Bows/Crossbows, `Slice 17` Black-Powder & Magitech — all mounted on `weapon-cards.ts` + `projectile.ts`, `[Open]` exact star-tier stat/EP tuning):

- **Shields (`W2` Offhand):** Grant `PWR`, primary `BlockChance`, and a `W2` defensive active — `Wood Shield` (low `PWR`/Block, `3s` HP shield), `Kite Shield` (mid `PWR`/Block, `3s` HP shield + CC resist), `Tower Shield` (mid `PWR`, high Block, `3s` immunity bubble — needs long CD/EP gate).
- **1H & 2H Melee Identities:**
  - *1H Swords:* `Machete` (Bandit), `Shortsword` (Fighter), `Cutlass` (Pirate), `Scimitar` (lifesteal special), `Dao` (teleport-behind backstab crit + anti-heal).
  - *2H Hammers & 2H Swords (`weapon1`+`weapon2` occupied, `W1` big skill + `W2` empty/locked):* `2H Hammers` bring stun/knockback AoEs (`Heavy Smash`, `Thunderclap`, `Power Charge`); `2H Swords` (`Longsword`, `Katana`, `Claymore`, `Zweihander`) stack **Bleed** (`% HP & EP` drain) on crits with `Cleave`, `Earthsplit`, `Whirlwind`, and `3+`-target blink slash (+Bleed/anti-heal).
- **Expanded Bows & 1H Crossbows:** Innate bow pierce with subtype specials (`Bow` → 3-arrow `Multishot`; `Longbow` → guaranteed-crit `Snipe`; `Giant Bow` → attack-speed burst); `1H Hand Xbow` and `Xbow Repeater` (`5`-shot mag + reload CD, dual-wieldable or Sword+Xbow).
- **1H Elemental Staffs *(converts main-hand basic attack to ranged bolt; chance-based `3s` procs)*:**
  - *Fire (`1.5s` cast, **Burn** `% DoT`):* `Blast Staff` (single-target `Fire Blast`), `Hot Staff` (toggle fire attacks), `Flame Staff` (`2×` Burn, cone `Flamethrower`).
  - *Ice (`1.0s` cast, **Frost** speed slow → Freeze):* `Cold Staff` (toggle frost), `Nova Staff` (AoE freeze `Nova`), `Shatter Staff` (`Ice Shot` deals `3×` dmg vs frozen targets or builds Frost → Freeze).
  - *Lightning (`0.5s` cast, **Shock** `% dmg dealt/taken` + sky-lightning attraction in Storms):* `Lightning Staff` (`1–3+` chain bounce at `0.5 × Accuracy`), `Quick Staff` (`3s` atk/cast haste), `Surge Staff` (`3s` reduced EP cost + 3-target bouncing basics).
  - *Holy (`2.0s` cast):* `Smite Staff` (`1.5×` vs Undead), `Mend Staff` (`3s` HoT), `Heal Staff` (`1–3` target split heal — best suited to enemy support priests or future companions, gated by high EP cost so camp food stays core).
- **Black-Powder & Magitech Devices *(Slice 17)*:** `1H Flintlock Pistol` (haste), `1H Hand Cannon` (explosive AoE), `2H Flintlock Rifle`, `2H Two-Cannon` (shotgun cone), plus EP-fueled **Magitech** devices (`Energy Repeater` 30-shot overheat + vent skill; `Auto Cannon` rotary cannon; `Energy Accelerator` continuous EP beam + `1.5×` Overload — in PixelLab prompts, describe physical medieval materials like *wood, brass, bronze, iron + glowing rune/crystal core* rather than raw `"magitech"`).
