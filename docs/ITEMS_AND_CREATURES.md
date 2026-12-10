# Botrun 2D — Creatures, Items, Loot & Recipes Catalog

Read this file when adding or tuning mobs, NPCs, drop tables, scraps, chests, gold sources, armor sets, weapons/arrows, consumable buffs, or crafting recipes. Keep under `32 KB` / `500 lines` (`< 500 chars/line`). When this catalog nears `28 KB`, split into `docs/CREATURES.md` and `docs/ITEMS.md` and update the Document Router in [BOTRUN_DESIGN.md](../BOTRUN_DESIGN.md).

## Creatures, NPCs & Drop Table

- **Drop pacing:** Wildlife and chest drop rates are restrained (`50%` reduced from early alpha). Any mob can drop a chest at low odds, and plain `Feather` also drops occasionally from weak/mid random loot pools and chests.
- **Gold & pack drop scaling:** Solo baseline wildlife drops usable/tradeable loot while **Human Bandits, Brown Bears, and Walking Toadstools** always drop Gold. Under the next-up `EPB` horde overhaul, **Lucky Treasure Mobs** also drop bonus Gold/Chests, and `Count > 1` packs scale down per-minion item/intact-gear drop odds ($1 / \text{Count}^{0.75}$) while consolidating pack value into larger Gold drops so `200`-slot bags don't spam-overflow (`[Open]` exact values/sinks).
- **`EPB` & shared 4-stat creature scaling *(see [docs/WORLD_AND_PVE.md](WORLD_AND_PVE.md))*:** Live build still uses baseline species ranges below; next-up `EPB` overhaul puts all NPCs/wildlife on the player's `stats.ts` 4-stat engine (`Level` + `+3 SP` across `PWR/SPD/ENR/LCK`), dresses humanoids via virtual Shop gold (allowing armed NPCs to cast `~0.6s`-telegraphed weapon specials at higher EP costs with a `≤2–3` horde cast cap), and upgrades wildlife via `0★–3★` **Mutations**.
- **`0★–3★` corpse chests & animal material packs:** Defeated armed enemies drop `1` **`0★–3★` Chest** (`0★ Wooden` → `1★ Iron/Reinforced` → `2★ Red & Gold` → `3★ Prismatic`, tiered by worn gear value); defeated wildlife drops a **`0★–3★` Material Pack / Box** holding **that exact creature's materials/food** (e.g., Chicken pack always yields `Feathers` / `Egg` / `Raw Chicken`).
  - **Pickup & Inventory opening:** Left alone, the Bot randomly grabs `50%` of containers; active players collect `100%` via `Swipe` / `Tap` (`MENU` switch `[Experiment]`). Both stack cleanly in the **Bag** and **open inside Inventory**.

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

At base Luck, **`70%` of a defeated NPC's worn equipment breaks** (`30%` intact base → `55%` cap with `LCK`) and packs into their corpse chest as material-matched scraps. Composite wooden-hafted gear (e.g., axes, hammers, spears) also yields `Wood Scraps` when destroyed:

| Material / Source | Resulting Item | Crafting & Camp Uses |
| :--- | :--- | :--- |
| **Cloth** | `Battle Scraps` (`Linen Rag`, `Bound Cloth`, `Burlap Rag`) | Campfire kindling (`5` kindling lights a cold fire) |
| **Wood** *(wooden weapons, axe/hammer hafts, humanoids, wood mobs, future woodcutting `[Deferred]`)* | `Wood Scraps` | `0★` Wooden Arrow tip; campfire kindling |
| **Stone** *(common trash drop from low-tier mobs/animals, rock mobs, stone hammers)* | `Stone` *(replaces rusty tip)* | `1★` Stone-Tipped Arrow tip |
| **Rusty Metal** *(e.g., `Rusty Shank`)* | `Rusty Metal Scraps` | Trade / scrap recycle |
| **Clean Iron / Metal** | `Metal Scraps` | `2★` Metal-Tipped Arrow tip |
| **Bronze** *(low-chance random drop for now; Bronze gear `[Deferred]`)* | `Bronze` / `Bronze Scraps` | `3★` Bronze-Tipped Arrow tip |
| **Leather** | `Leather Scraps` | Future leather crafting / repairs |

## Chests, Relics & Consumables

- **Unopened Chests & Material Packs (`0★–3★`):** Stack in Bag by container type and star tier until tapped inside **Inventory** while running or at camp:
  - **Armed-Enemy Chests (`0★–3★`):** **`0★` Wooden** → **`1★` Iron / Reinforced** *(new tier)* → **`2★` Red and Gold** → **`3★` Prismatic** *(top; reliable HUD Artifact & `Grace` source)*.
  - **Wildlife Material Packs (`0★–3★`):** Package/box containers queuing the killed animals' actual crafting/food drops (e.g., Chicken `Feathers`/`Eggs`, Wolf `Wolf Meat`, Bear `Bear Fur`).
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
  - *1H Melee (dual-wieldable across `W1`/`W2`; full **`0★ → 3★` combine chains** for every weapon queued next — live build stops at `0★/1★` on most melee):*
    - Clubs/blunt (`Wooden Club`, `Reinforced Club`, `Stone Hammer`, `Spiked Mace`) → `Crushing Blow` (`60 EP`, `6s` CD, AoE slam); blades/shanks (`Rusty Shank`, `Iron Dagger`) → `Flurry Stab` (`42 EP`, `4s` CD, burst + `3s` Haste); heavy blades/polearms (`Iron Hatchet`, `Shortsword`, `Iron Trident`) → `Whirlwind Cleave` (`54 EP`, `5s` CD, AoE sweep). *(`Power Strike` VFX is built and reserved.)*
  - *2H Bows (`4`, `twoHanded`):* `0★ Short Bow` → `1★ Recurve Bow` → `2★ Hunting Bow` → `3★ Reinforced Longbow` (3-of-a-kind combine; final `1★–3★` naming `[Open]`). Grants `W1` `Piercing Shot` (`48 EP`, `4.5s` CD, `155px`) + `W2` `Shot` (`0 EP`, `122px`).
  - *Arrows (`0★–3★` + same-star **Masterwork** — live build still names `1★` Rusty / `3★` Masterwork, updating next):* `0★` **Wood-Tipped Arrow** (`+2`), `1★` **Stone-Tipped Arrow** (`+4`), `2★` **Metal-Tipped Arrow** (`+7`), `3★` **Bronze-Tipped Arrow** (`+10`). Workbench **all-Perfect** crafts a **Masterwork** version at the *same* star (colored name + bonus damage); stackable in `Weapons` tab, highest-damage loaded first, never combines.

## Camp Workbench Recipes (`game/experiment/crafting.ts`)

| Output (Yield) | Ingredients (per `1×` batch; supports `1× / 2× / 4×`) | Tip Material → Fixed Star (`Marks × batch`) | Quality Rules |
| :--- | :--- | :--- | :--- |
| **Arrow Bundle** (`5` base arrows) | `1× Firewood` *(shaft)* + `1× Tip Material` + `4× Feathers` | `Wood Scraps → 0★` (`3`); `Stone → 1★` (`4`); `Metal Scraps → 2★` (`5`); `Bronze → 3★` (`6`) | `-1` arrow per `Miss`; doing well (`0 Miss`) adds **bonus arrows**; **all Perfect** crafts same-star **Masterwork** arrows (colored name + extra damage, star unchanged) |

## Future Offhands, Weapon Families & Elemental Arsenal `[Proposal]`

Owner brainstorm notes queued for post-`EPB`/road expansion (stamping via existing `ActorSheet` hand sockets and Slice 1's `600`-projectile pool):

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
- **Black-Powder & Magitech Devices `[Proposal]`:** `1H Flintlock Pistol` (haste), `1H Hand Cannon` (explosive AoE), `2H Flintlock Rifle`, `2H Two-Cannon` (shotgun cone), plus EP-fueled **Magitech** devices (`Energy Repeater` 30-shot overheat + vent skill; `Auto Cannon` rotary cannon; `Energy Accelerator` continuous EP beam + `1.5×` Overload — in PixelLab prompts, describe physical medieval materials like *wood, brass, bronze, iron + glowing rune/crystal core* rather than raw `"magitech"`).
