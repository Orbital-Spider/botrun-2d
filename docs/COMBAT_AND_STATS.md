# Botrun 2D — Combat, Stats, Loot Laws & Death

Read this file when working on weapons, bows, skills (`W1`/`W2`), Parry/Block/Dodge, the 4-stat system, equipment/combine/enchant rules, HUD artifacts, Grace revival, or level-up presentation. For creature tables, gear catalogs, and drop odds, see [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md). For enemy `EPB` spawning and NPC specials, see [WORLD_AND_PVE.md](WORLD_AND_PVE.md).

---

## Combat, Weapons & Bows

### Classless Auto-Combat, Unit Exclusion, Surround & Melee Footwork
- Weapons and armor mix freely with no class restrictions.
- Basic attacks are **single-target by default** (unarmed, 1H weapons, and 2H Bows); **only 2H melee weapons** (e.g. `Trident`) cleave regular basic attacks in an AoE.
- 1H weapons and Bows pair single-target basic attacks with AoE or piercing active skills.
- **StarCraft Surround & Mob Exclusion Cage (`spawner.ts`, `main.ts`):** Arriving mobs organize into universal `12`-inner / `16`-outer surround rings with dynamic melee reach scaled for large Beasts/Bears. Circular actor exclusion cages (`resolveActorCollisions`) are `[Deferred]` (currently disabled for future rework).
- **Realistic Duel Footwork (`main.ts`):** Between melee swings, both the Bot (`Play` mode) and aggroed mobs (most agile/frequent on Human Bandits) periodically sidestep and circle around their opponent away from nearby crowds so duels feel lively and organic.

### Dual-Wield, 2H Melee & Weapon Specials (`W1` / `W2`)
- **3D Floating Weapon Cards (`weapon-cards.ts`):**
  - `1H` melee weapons (`W1`/`W2`) mount on true `45°`-turned rigid 3D quads locked per frame to the `8×7` idle/running hand sockets (`HAND_3D_W1`/`HAND_3D_W2`, with `HAND_3D_W2` also ready for future `1H` shields), pointing **parallel to the character's 3D facing/run direction** (`+5%` `CritChance` while dual-wielding).
  - Armed humanoids suppress the bare-fist `Cross Punch` body animation while attacking so the 3D weapon card owns the strike cleanly (unarmed Humans and Skeletons share `Cross Punch` as their default unarmed attack); weapon families vary strikes (alternating forehand/backhand `1H` slashes, diagonal overhead-to-low blunt smashes, and dynamic dagger thrusts) with crisp white blade-tip swooshes.
  - `2H` melee (`Trident`, future Greatswords/`2H` Hammers) locks `weapon2`, leaves `W2` blank, uses a non-clipping full-front **3D cross-body front carry** across the torso between both hands with frame-locked stride pump (zero extra run clips), and alternates broad `2H` front sweeps and heavy `2H` forward lunges on basic AoE attacks (reserving full `360°` orbital spin for `Whirlwind Cleave`).
  - **2H weapon AoE ability scaling:** All AoE active abilities on `2H` weapons have **`2×` wider / bigger radius** than `1H` counterparts (`2H` `Whirlwind Cleave` `92px` vs `46px`, future `2H` `Crushing Blow` `96px` vs `48px`, `2H` Bow `Piercing Shot` `56px`-wide / `28px` half-width piercing corridor).
  - **2H Bows** grip the middle leather handle one-handed in the frame-locked **Right Hand (`HAND_3D_W1`)** (tilting horizontally during East/West side-running and clearing well forward on North with zero back-clipping), raise forward into a **`~40°`-canted 3D draw** aimed at the target with a coplanar nocked arrow pinned to the pulled string when stopping to shoot, and swing a 3D bow-limb bash when out of arrows.
- Thumb-reachable weapon skills (`Crushing Blow`, `Flurry Stab`, `Whirlwind Cleave`, `Piercing Shot`; `Power Strike` VFX is built and reserved) cost **3× higher EP** (`42–60 EP` base, scaled by `EPcostMult`), making EP gear, `Fresh Milk`, and `Golden Potion` build-defining.

### Skill Targeting & Input Rules
- Tapping `W1`/`W2` (or bow `Shot`) fires immediately if the target is in range.
- Otherwise, it locks the nearest **on-screen** enemy and sprints in to cast on arrival (`"No target"` toast only when no enemy is on screen).
- Taps within the final `0.05s` of cooldown fire cleanly.
- Arriving short on EP cancels with a `Need N EP` toast; tooltips show Power-adjusted EP cost.

### Two-Handed Bows & Arrows
- **Equip & HUD slots:**
  - Equipping a bow empties and locks `weapon2`; equipping any 1H weapon removes the bow.
  - Bow regular attacks (`Shot`, `W2`, `122px`, showing loaded arrow `icon` / `★` / `×N`) are **single-target** (never AoE).
  - `W1` holds piercing/AoE bow skills like `Piercing Shot` (`155px` line hitting every enemy along its path).
  - The Bot auto-shoots in combat; tapping `Shot` fires via skill targeting.
- **Stop-to-shoot cycle:**
  - Both `Shot` and `Piercing Shot` run `stop → aim → draw → release → recover` with a thin brown shot bar under the Bot.
  - `0★` base timings: aim `0.25s`, draw `0.45s`, recover `0.2s`, plus `0.75s` inter-shot pause; higher stars shorten aim/draw and `SPD`/Haste scales all timings.
  - EP, cooldown, and arrow are spent on release; steering away cancels free.
  - If the target slips out of range mid-draw, the Bot steps closer (`0.6×` speed) while holding draw.
- **Play-mode kiting, provocation & loot priority:**
  - Ranged hits provoke targets for `8s`.
  - When a hostile mob is within `110px` and the Bot isn't mid-draw, the Bot finishes release and retreats one committed `95px` along the road (max `1.4s`) once per shot.
  - A threat within `80px` during `aim` cancels aim to retreat first.
  - Bow loot-pickup radius widens (`230px` vs `54px`), and in `Play` mode the Bot loots nearby drops before firing on unprovoked passive wildlife.
- **Arrows (`0★–3★`) & melee fallback:**
  - Every shot (`Piercing Shot` included) spends `1` arrow, highest damage first, adding flat damage (`+2 / +4 / +7 / +10` for `0★–3★`; legacy Masterwork `+4 / +6 / +9 / +13`; craftsmanship adds `0/1/2/4` flat bow damage).
  - Arrows fly as pooled projectiles and benefit from `Gold Shots`.
  - With `0` arrows, `Shot` greys out, `Piercing Shot` disables, and the Bot melee-bashes with the bow for weak damage.
  - Arrows stack, sort after weapons in the `Weapons` tab, and never 3-of-a-kind combine.

### Combat Feedback & Parry `COUNTER` QTE
- Melee swings render a white swoosh arc + SFX; hits spawn `3×` `600`-weight 3D arcing damage numbers (`N!`, spark particles, and subtle micro-shake on crits — never a text toast).
- **Defense roll order:** `Accuracy → Crit → Dodge (0 dmg, no QTE) → Parry (0 dmg + QTE) → Block (% dmg reduction, no QTE)`.
- **Parry (`ParryChance` ≠ `BlockChance`):**
  - Melee-weapon only; starts rare (`1.5%` at `Lv. 1 / SPD 1`) and scales **primarily with `SPD` (`+0.45%/SPD`) and secondarily with `Level` (`+0.15%/Lv`)**.
  - Deflects a melee blow (`0` dmg) and pops a **circular** `1.05s` **`COUNTER`** radial-ring QTE button above `#hud-lower` (`KeyC`, `6.5s` horde CD) for a free `100%` Critical riposte; immediately disappears if the parried attacker dies before the window ends.

---

## 4-Stat Parent/Child System (`game/experiment/stats.ts`)

Leveling requires **`80 + 60·(Lv−1) + 6·(Lv−1)²` XP** (`~2×` slower curve) and grants **`+3 SP`** (`UnspentSP`), allocatable only to `PWR`, `SPD`, `ENR`, or `LCK` (`Level` is unmodified). Every NPC and animal shares this exact stat engine, with **`3×` base health** across the player (`270` base HP, `+26/ENR`, `+22/Lv`) and all creatures.

- **Parent formula:** `(Base + AddMods) * (1 + MultBonus)` *(in `StatModifiers.mult`, `0.10` = `+10%`)*
- **Child formula:** `(Base + ParentCurrent * ScalingFactor + AddMods) * (1 + MultBonus)` *(exact scaling factors & costs `[Open]` for tuning)*

| Parent (Color) | Live Derived Child Stats | Notes |
| :--- | :--- | :--- |
| `Level` *(auto)* | `Accuracy`, `AttackEPcost`, `CCchance` | Scales passively with level (+ subtle `LCK` nudge on `CCchance`) |
| `Power` (`PWR`, Red) | `DamageAmp`, `EPcostMult`, `CritChance`, `PierceCount`, `CCduration`, `EfctChance`, `CCbreak` | `EPcostMult` scales `>1 PWR`; dual-wield `+5%` Crit; `PierceCount` adds arrow pierce; `CCbreak` shortens incoming CC |
| `Speed` (`SPD`, Blue) | `DodgeChance`, `ParryChance`, `BlockChance`, `MoveSpeed`, `AttackSpeed`, `CastSpeed` | `Parry` scales mostly with `SPD` (+ minor `Level`, melee-only); modest reflex `Block`; `CastSpeed` hastens bow/casts |
| `Energy` (`ENR`, Green) | `MaxHP`, `MaxEP`, `HPregen`, `EPregen`, `EfctDuration`, `AbilityRegen` | Sustains vitals, DoT/status duration (`EfctDuration`), and `W1`/`W2` cooldown recovery (`AbilityRegen`) |
| `Luck` (`LCK`, Yellow) | `DropRateMult`, `RareFindMult` *(+ slight `Crit`, `Dodge`, `EfctChance` & `CCchance` nudges)* | Scales drop/chest/relic/Grace odds, intact bandit gear (`30%→55%`), Golden Lucky Mobs, and lucky procs |
| *Childless combat* | `CritDmgMult`, `BlockDmgRdct`, `MinBasicAtkDmg`, `MaxBasicAtkDmg` | Modified by weapons, shields, mutations, and buffs |

---

## Core Loot & Equipment Laws

Full creature stats/drops, `0★–3★` Cloth/Leather/Metal catalogs, weapon/arrow tiers, scrap mappings, and recipes live in [ITEMS_AND_CREATURES.md](ITEMS_AND_CREATURES.md). Core laws:

- **Visible modular equipment:** Each worn piece renders independently over the boxer-clad Bot (`10` slots, offscreen composited per human). **No physical/magical resists and no durability** — armor adds HP, EP, and Stat bonuses only.
- **Gathering tools vs combat weapons (`isGatheringTool`):** Fishing rods (`weapon-rod-0..3`), `Woodcutter's Hatchet`, and `Miner's Pickaxe` work directly from Bag without equipping, have **zero weapon abilities (`W1`/`W2`)** and **zero main combat stats** (rods grant `Luck` only, including `+1..+3` enchants), do not grant armed parry or dual-wield speed, and deal **flimsy minimal basic damage** (`1–2` base on rods, `2–4` on hatchet/pickaxe) if equipped in hand.
- **3-of-a-kind star combine (`0★–3★`, `5★` `[Deferred]`):** `3` matching gear copies sharing the same item, star, **exact same enchant level (`+0..+3`), and craftsmanship grade** (bag + equipped) combine into `1` next-star piece preserving both enchant and craftsmanship (mixed grades cannot combine; arrows do **not** combine).
- **Chaos Gem enchanting (`+1` to `+3`):** **Equipped** enchantable gear (armor, weapons, wings & back gear — selected from a fixed `5×2` mobile equipped-gear grid) enchants up to **`+3`** using **`Chaos Gems`**, with rising failure odds that consume the gem and reset previous enchants on that item to `+0` (base item survives), plus escalating per-level visuals (**particles, animated shader, glow**).
- **Craftsmanship stats [Experiment]:** Normal/Good/Excellent/Masterpiece scale a crafted gear item’s positive base stats by 1.00/1.08/1.18/1.30, rounded with a minimum +1 on non-normal positive stats. Combat weapons add 0/1/2/4 flat damage. Enchant stats are additive and separate.
- Food recovery, Gold Shot damage multiplier, bait power and sell value scale with the same quality multipliers; refined materials preserve grade and sell value. Matching-grade stacks stay distinct.
- **70% Bandit gear destruction:** Defeated Bandits destroy `70%` of worn gear into material-matched scraps (`Battle`, `Wood`, `Stone`, `Metal`, `Leather` — `Rusty Metal Scraps` retired in favor of `Stone`) at base Luck (`30%` intact base → `55%` cap with `LCK`).
- **Corpse chests & animal loot bags:** Armed kills drop **`0★–3★` Chests**; wildlife drops **`0★–3★` Loot Bags** (`LOOT` tag). Ground containers batch via `ContainerBatch`, merge nearby same-category drops into multi-parcel containers (`0★→3★` visual upgrade, zero loss), cap translucent **white bubble auras** (`LootAuraBatch`) to the **nearest `10`**, and open stacked inside Inventory (`MENU` **`Loot: Both / Swipe / Tap`** `[Experiment]`).
- **Goblin Trader & Pack Mule:** Spawns randomly at camps (`5–20m` stay), travels mostly off-road with occasional road crossings, plays spoken English quips, and gates Shop/Sell access by proximity.

---

## Death, Artifacts, Grace & Level-Up Presentation

- **HUD Artifact unlocks & Grace items:**
  - A new Bot starts with **`0 Grace`** and empty HUD slots for `Gold Shots` (fills once holding Gold Shot consumables), `Golden Potion` (`Golden Flask` relic), and `Divine Rescue` (`Divine Rescue Seal` relic).
  - Relics and stackable `Grace Feather` items enter Bag first: tapping a relic permanently unlocks its HUD slot with an auto-pausing tutorial popup (duplicates sell to Trader); tapping a `Grace Feather` consumes `1` for `+1 Grace`.
- **Grace revival vs permadeath:**
  - **`1 Grace = 1 extra life`**.
  - At `0 HP` with `Grace ≥ 1`: consumes `1 Grace` and revives with crimson-red VFX, a downward-drifting animated Grace feather sprite, and resurrection SFX (`[Open]` revival HP & position).
  - At `0 HP` with `0 Grace`: dramatic death SFX plays, the Bot is permanently deleted, the active Auto-Save (`botrun.activeRun.v1`) is wiped immediately, and **Bot Lost** returns smoothly to **Start New Bot** or **Main Menu** (preserving the `2`-slot **Cross-Bot Heirloom Stash** `botrun.heirloomStash.v1` accessible via `#stash-pop` at safe Camps & Main Menu; `[Open]` final slot cap).
- **Auto-Save & Load (`Slice 9` — `game/experiment/save.ts`):**
  - String-ID-based, schema-versioned (`v1`) local Auto-Save (`localStorage`) persists active Bot state: equipped gear + `+1..+3` enchants + craftsmanship, Bag + `Mark Sell` tags + FIFO container parcels, Gold, Level/XP/SP/allocated stats, `hp` + `savedMaxHp` (migrating legacy saves to the `3×` HP scale), unlocked Relics, Grace, Flask/Lantern tiers & fuel, active buffs (preserving buffed Max HP), cooldowns, `runSeed`, `chunkSpecs`, `heroRow`/`heroX`, `atCamp`, and `distanceMeters`.
  - Checkpoints automatically on camp rest, equip/combine/enchant, loot/gather/shrine/crossroads, container open, level-up/SP spend, chunk crossing, `visibilitychange` hidden / `pagehide` / `beforeunload`, and periodic `10s` intervals, safely ignoring any removed/unknown item IDs on load and clearing hostiles within a `210px` safe bubble.
- **Level-up presentation & fast-level governor:**
  - Normal level-ups play staggered volumetric **3D divine light cylinder pillars** (`1..6` beams at `0.22s` stagger: `outerCyl`/`coreCyl` + flare cone + dual rings + sparks + staggered thunder/choir/holy SFX), with lightweight `#sp-choice-ui` (no animated CSS motes or aura pulse) and zero redundant Inventory DOM refreshes.
  - **Fast-leveling detection** (multiple level-ups within `4.5s` or `2+` levels at once) switches temporarily to **1 single lightweight 2D beam quad** + soft chime.
