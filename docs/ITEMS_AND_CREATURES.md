# Botrun 2D — Items, Equipment, Fishes & Recipes Catalog

Read this file when adding or tuning equipment sets, weapons/arrows, the Improvised Lantern, chests, `0★–3★` fishes, consumable buffs, or crafting/refining recipes. For the Creature Roster, V3 variants, drop tables, farm-mob Lard yields, and Bandit scrap matrix, see [CREATURES.md](CREATURES.md). Keep under `32 KB` / `500 lines` (`< 500 chars/line`).

## Chests, Relics & Consumables

- **Unopened Chests & Loot Bags (`0★–3★`, `≤ 8` stacked Bag slots via external FIFO queues):** Stack in Bag by container type and star tier (protected from `Mark Sell` Auto-Sell) until tapped inside **Inventory** while running or at camp:
  - **Armed-Enemy Chests (`0★–3★`):** **`0★` Wooden Chest** → **`1★` Ironbound Chest** → **`2★` Red & Gold Chest** → **`3★` Prismatic Chest** *(tiered by worn gear gold value; reliable HUD Artifact & `Grace` source)*.
  - **Wildlife Loot Bags (`0★–3★`, `LOOT` tag):** **`0★` Forager Loot Bag** → **`1★` Hunter Loot Bag** → **`2★` Prime Loot Bag** → **`3★` Alpha Loot Bag**, queuing each killed creature's guaranteed signature materials/food (+ Bear/Toadstool Gold).
- **Improvised Lantern & `Lard` Fuel (`32×32`, 3-candidate PixelLab gate):**
  - **Improvised Lantern (`60G` at Goblin Trader, rare loot/chest drop):** Sits in Bag (warm subtle gold radial gradient slot BG + auto-pausing tutorial popup on first acquisition) and emits a `2×`-brighter, **`2×`-wider (`276..392 px` across `0..3` Trader radius tiers)** soft distance-fading warm light sphere around the Bot at night.
  - **Manual Toggle & Fuel (Confirmed):** **No longer auto-lights** — tap `loot-lantern` in Inventory to toggle **`ON` / `OFF`** (lighting from `OFF` spends `1` Kindling and requires `Lard` fuel). While lit, burns **`Lard`** passively and **pauses Lard burn beside lit campfires** (or in the Lobby).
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
  - *No-Star Gathering Tools (`2`, `noStar: true`, `stats: {}`, zero weapon skills, work directly from Bag with 3D swings, flimsy `2–4` base dmg if equipped):* `Woodcutter's Hatchet` (`weapon-hatchet`, unlocks Tree Woodcutting) & `Miner's Pickaxe` (`weapon-pickaxe`, `14G/5G` in Trader `MISC` or pulled from `prop-pickaxe-rock`, unlocks Ore Mining; excluded from combat `WEAPON` shop/chest rolls).
  - *2H Melee Polearms (`4`, `twoHanded`, `basicAttackAoe: true`, `weapon-spear-{0..3}`):* `0★ Iron Trident` → `1★ Barbed Trident` → `2★ Steel War Trident` → `3★ Champion Trident` (locks `W2`, upgrades basics to **AoE Cleave** + `W1` `Whirlwind Cleave`; `32×32` inventory icons + `64×64` Slice 7 3D weapon sprites).
  - *2H Bows (`4`, `twoHanded`, `basicAttackAoe: false`):* `0★ Short Bow` → `1★ Recurve Bow` → `2★ Hunting Bow` → `3★ Reinforced Longbow` (`3`-of-a-kind combine; `32×32` inventory icons + `48×48` (`0★–2★`) / `64×64` (`3★` Longbow) **empty-string draw clips** where the engine renders the equipped arrow tier on the string). **Single-target** `W2` `Shot` (`0 EP`, `122px`) + `W1` `Piercing Shot` (`48 EP`, `4.5s` CD, `155px` line).
  - *Arrows (`0★–3★` + same-star **Masterwork**):* `0★` **Wood-Tipped Arrow** (`+2`, MW `+4`), `1★` **Stone-Tipped Arrow** (`+4`, MW `+6`), `2★` **Metal-Tipped Arrow** (`+7`, MW `+9`), `3★` **Bronze-Tipped Arrow** (`+10`, MW `+13`). Workbench **all-Perfect** crafts a **Masterwork** version (`ammo-arrow-mw-0..3`) at the *same* star (golden name + `MW` tag + bonus damage); stackable in `Weapons` tab, highest-damage loaded first, never combines.
  - *`0★–3★` Fishing Rods (`Slice 11`, `weapon-rod-0..3`, **`Luck`-only** `+1/+2/+4/+7`, zero weapon skills, works directly from Bag, flimsy `1–2` base dmg if equipped):* `0★ Improvised Willow Rod` → `1★ Ashwood Angler Rod` → `2★ Brass-Reel River Rod` → `3★ Masterwork Bronze Rod` (combinable `3`-of-a-kind; `+1..+3` enchants scale `Luck` only; excluded from NPC Bandit weapon rolls).

### Fishing Baits, Crates & `0★–3★` Disjoint Fish Roles *(Slice 11)*

- **Graded Baits (`12`) & `River Seaweed`:**
  - *Baits (`-sm`/base/`-lg` sub-grades):* Thrifty fast (`Dew-Worm 13%`, `Field Cricket 25%`, `Cavern Glowworm 38%`), balanced/treasure mid (`Earthworm 15%`, `Meadow Hopper 28% +2% Crate`, `Cave Glowgrub 42% +3% Crate`, `Brass Wire-Fly 55% +5% Crate`, `Gilded Dragonfly 60% +6% Crate`), and high-perk (`Nightcrawler 18% +Prime`, `Sun-Locust 32% +4% Crate`, `Aether Glowgrub 47% +Prime`, `Master Feather-Fly 66% +25% Prime/+8% Crate`).
  - *`River Seaweed` (`loot-seaweed`):* `4%–17%` snag disguised as a fish while reeling; eats raw (`2s`, `+8 HP/s · +3 EP/s`), sells `1G`, or spins `3× → 2× Coarse Thread`.
- **Rare Terraria Fishing Crates (`0★–3★`, `~4–5×` rarer, nudged by Treasure Baits, Debris & deep off-road Lakes; FIFO stackable, `Mark Sell`-protected):**
  - `0★ Waterlogged Wooden` (`5–11G`, Worms/Hoppers, Ore/Arrows, `22%` `0★` gear/Rod) & `1★ Riveted Iron` (`12–22G`, Hoppers/Glowgrubs, Iron/Coal, `45%` `0★–1★` gear, `5%` Chaos Gem).
  - `2★ Gilded Sunken` (`25–42G`, Glowgrubs/Dragonflies, Gold/Bronze, `2★` gear, `12%` Chaos Gem, `8%` Relic/Grace) & `3★ Ancient Reliquary` (`48–75G`, Dragonflies, Bronze/Quartz/Gold Shots, `3★` gear/Cape/Wings, `28%` Chaos Gem, `18%` Relic/Grace).
- **`0★–3★` Fish Star System & 5 Mutually Exclusive Roles (`14` species, ZERO cook/refine overlap):** Every fish rolls `0★–3★` (scaling stats, sell Gold, cook/refine yield, and reel difficulty) and belongs to **one** distinct role (with legacy `-sm`/bare/`-lg` saves migrated automatically via `normalizeLegacyItemId`):
  - **4 Cookable Food Fishes (`RAW` tag, `cookable: true`, `food-fish-0..3`):** `River Trout` (`3–10G`), `Mirror Carp` (`3–10G`), `Northern Pike` (`4–14G`), `Golden River Eel` (`4–14G`). `2★` yields `+1` bonus fillet on a `3★` cook; `3★` always yields `2×` fillets.
  - **2 Sell-Only Prize/Trophy Fishes (`PRIZE` tag, teal-gold `.prize-slot` BG, not cookable/refinable):** `Gilded Sun-Bream` (`22/30/46/72G`) & `Abyssal Coelacanth` (`52/74/110/165G`) — high-bounty Trader treasures (`>=30G` sparkles in Bag).
  - **2 Instant Consumable Buff Fishes (`BUFF` tag, `.cons-buff` purple BG, tap in Bag anywhere, not cookable):** `Dune Scarab-Barbel` (`12–38G`, `+60..200 HP` & `8–15m` *Scarab Carapace* `+12% MaxHP/+8% Block`) & `Glacier Glass-Char` (`14–42G`, `+25..85 EP` & `8–15m` *Glacier Quicksilver* `+16 Move/+18% Atk Spd`).
  - **2 Hand-Held Lucky Charm Fishes (`CHARM` tag, emerald `.charm-slot` BG, `W1`/`W2` 3D hand item, `3`-of-a-kind combinable `0★–3★`, flimsy slap, zero skills/Chaos enchant, excluded from Shop/Chests/Bandits):** `Sunscale Koi Charm` (`weapon-charm-koi-0..3`, `+2/+4/+7/+11 LCK`, `11–44G`) & `Crypt Angler Charm` (`weapon-charm-blindfish-0..3`, `+2/+4/+7/+11 ENR`, `14–54G`).
  - **4 Refine-Only Material Fishes (`REFINE` tag, steel-cyan `.mat-fish-slot` BG, NEVER cookable, yields `1×/2×/3×/4×` per `0★–3★` fish):** `Ironsnout Gudgeon` (`9–28G` → Raw Iron Ore / Forge Iron Ingot), `Cinderbelly Lamprey` (`8–26G` → Coal without lit fire), `Aether-Spine Sturgeon` (`15–46G` → Aether Quartz / Sacred Essence), `Ancient Bronzeback Arapaima` (`22–68G` → Bronze).

## Camp Workbench Recipes (`game/experiment/crafting.ts`)

| Output (Yield) | Ingredients (per `1×` batch; supports `1× / 2× / 4×`) | Tip Material → Fixed Star (`Marks × batch`) | Quality Rules |
| :--- | :--- | :--- | :--- |
| **Arrow Bundle** (`6` base arrows) | `2× Arrow Shafts` + `1× Tip Material` + `3× Feathers` | `Wood Scraps → 0★` (`3`); `Stone Tips → 1★` (`4`); `Iron Ingot / 2× Metal Scraps → 2★` (`5`); `Bronze → 3★` (`6`) | `-1` arrow per `Miss`; `0 Miss` adds bonus arrows; **all Perfect** crafts same-star **Masterwork** arrows (`+2–3` extra bow dmg, standard sell price) |

### Material Refining, Workbench Expansion & `Back`/`Wings` *(Live in Slice 10)*

See [CAMP_AND_CRAFTING.md](CAMP_AND_CRAFTING.md) for Forge Camps, `Coal`, and bite-sized refining/crafting UX:
- **Volumetric 3D `Back` & `Wings` Slots (Simultaneous Wear):**
  - *Capes (`Back`):* Collar-pinned, tight-cropped volumetric `8×3` Verlet cloth (inner lining + side/bottom hems) across WoW lengths (`25/36/46/60px`, `3★` ground-dragging). `0★` simple capes are craftable; `2★–3★` Grand Capes come from Bosses & `3★`/Event chests (never ordinary Trader stock).
  - *Wings (`Wings`):* Sleek watertight `4×2` vertex-shared volumetric flapping Wings (`fwidth` Sharp-Bilinear Texel-AA + soft AA rim) beneath `Back` gear (`+8/+15/+24/+34` Move Speed). `2★–3★` Wings levitate in mid-flight poses and **fly unimpeded over water**; all `3★` Wings radiate theme-matched self-lit glow, outer bloom halo, ground light & motes (**Celestial Gold** Seraph, **Abyssal Crimson** Dragon, **Astral Sapphire + Star-Gold** Sovereign).
  - *Enchanted Gear Trails (`+1..+3`):* All enchanted Weapons, Wingtips, Cape hems, Quivers/Packs & Armor emit colored particle wakes (`+1` Cyan, `+2` Violet-Magenta, `+3` Abyssal Crimson/Violet/Gold) that grow denser & longer with each `+` tier.
  - *Wing Crafting & Drops:* Craftable `0★–3★` (`Chaos Gems`, `Grace Feathers` from Bag or `Grace` pool, `Sacred Essence`, `Aether Quartz`, `Gold Dust`, `Feathers`; smaller wings cheaper than `2★–3★`); also drop from **Bosses** (high chance; low-lvl bosses favor `0★–1★`, high-lvl favor `2★–3★`) and **theme-matched Rare Monsters** (Golden/Mutated/Leaders: `Abyss` dark/undead, `Astral` arcane/frost, `Seraph` radiant/champions).
  - *Quivers & Packs (`Back`):* Chunky 4-slice 3D Magical Quivers (`200/320/460/650` arrows outside Bag + `15–35%` Arrow Saver) and Traveler Packs (`+25..+85` Bag slots + `+1/+2` gather/mine yield).
- **Crushable-Pill `Gold Shots` & 3-Tier Crafting Matrix (Confirmed):**
  - *`Gold Shots` (`×10`, Perfect `×13`):* `Gold Dust` + `Sacred Essence` + `Brittle Pill Shells` *(baked `Slime Gel`)*.
  - *`Iron Ingot` (`48G/18G`) & `0★` Armor:* Smelting `1× Iron Ingot` takes `3×` ore (`6× Raw Iron Ore`, `9× Metal Scraps`, or `2× Ironsnout` + `1× Coal`). `0★` Armor costs: Cloth (`1–2× Bolt + 2× Thread`), Leather (`2–4× Cured Leather + 1× Silk Cord`), Metal (`Forge`, `3–6× Iron Ingot + 3× Straps`).
  - *Craftable `0★` Weapons, Wings & Trader Pricing:* All `8` starter `0★` combat weapons craft in `Weaps` (`Club/Shank/Hammer/Short Bow` at Workbench; `Mace/Axe/Shortsword/Spear` at Forge). Wings `0★–3★` scale `1/2/4/7` Chaos Gems + **`0/1/3/6` Grace**. Trader `MISC` bundles stackables and prices Chests strictly above liquidation value (never selling `3★` Prismatic Chests).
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
