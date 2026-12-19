# Botrun 2D — Core Design Spine

Owner's latest decisions override older notes. Untagged rules are **confirmed current design**; unconfirmed items are tagged `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`.

> **Spine & Chunk Architecture:** This file is the **lightweight core spine** — high-level loop, audio/visual identity, open questions, and active work. Detailed rules live in focused `docs/*.md` files (listed in the Document Router below) so every doc stays **easy to skim** (target `6–20 KB`, ceiling `32 KB` / `500 lines`, atomic bullets well under `500 chars/line`). State each rule in **one** owning doc only.

## Document Router (Read on Demand)

| Document | Scope | When to read |
| :--- | :--- | :--- |
| `BOTRUN_DESIGN.md` *(this spine)* | Premise, `Play`/`Dev` modes, pacing, time/weather, audio, open questions, `Current Work` | Always read first before planning or changing gameplay, progression, or UI |
| [docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) | **Active 18-slice checklist** (`[ ]`/`[x]` state, 10 continuity guardrails, Slices 10–18 specs) | **Always read when asked to "do the great plan" or "next slice"** — build 1 slice, mark `[x]`, stop for eval |
| [docs/COMBAT_AND_STATS.md](docs/COMBAT_AND_STATS.md) | Weapons, bows, `W1`/`W2` skills, Parry `COUNTER` QTE, 4-stat engine, loot/combine/enchant laws, death, Grace & Auto-Save | When working on combat, bows, skills, stats, enchanting, artifacts, Grace revival, Auto-Save, or level-up VFX |
| [docs/CAMP_AND_CRAFTING.md](docs/CAMP_AND_CRAFTING.md) | Camp rest/lighting, `#camp-actions`, Lantern, cooking, `3s` Food Regen/`Well Fed`, workbench crafting, gathering, woodcutting, ore mining & Stardew fishing | When working on camps, fires, Lantern, cooking, food buffs, crafting, gathering, woodcutting, ore mining, or fishing |
| [docs/UI_AND_HUD.md](docs/UI_AND_HUD.md) | Seamless in-world Main Menu, left-docked portrait Inventory, Trader shop/sell/`Mark Sell`, lower HUD 7-button row, tooltips, SP picker & toasts | When working on Main Menu, `inventory.ts`, `hud.ts`, `index.html`, Trader UI, tooltips, or HUD layout |
| [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md) | Seamless `2×`-wide 3-chunk road, rivers/ponds, Crossroads, `EPB` progression, `0★–3★` chests/bags, Survival Arena & `Traits/Talents`, `150`-mob hordes | When working on terrain/water/road gen, Crossroads, `EPB` spawning, Survival Arena/`Traits/Talents`, containers, or hordes |
| [docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md) | Boss fights (`auto-run` halt, `≥2×64px`, `#boss-hud`, 2-concept pixel gate), Biome catalog (`Undead` first, `Sakura`, SFW `Blood`), static mini-locations & Grave Robbing | When working on Bosses, `#boss-hud`, new Biomes, modular static mini-location stamps, or Grave Robbing |
| [docs/LORE_STORY_AND_SECRETS.md](docs/LORE_STORY_AND_SECRETS.md) | World lore, story arc, cross-Bot Lore Codex, seamless 2.5D cutscenes, off-road secrets, environmental puzzles & secret mini-locations | When working on lore, story beats, Lore Codex, in-engine cutscenes, off-road secrets, puzzles, or secret mini-locations |
| [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md) | Creature/variant drop table, `0★–3★` Cloth/Leather/Metal & weapons catalog, 70% scrap matrix, chests, recipes | When adding or tuning mobs, items, loot odds, scraps, gear tiers, buffs, or recipes |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module layout, Babylon.js camera/lighting/shadow/batching invariants, dev server & deploy handoff | Before modifying TypeScript code, shaders, rendering, or builds |
| [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md) | Visual identity, `/library/` style markers, 5–6 clip human animation budget, scenery & ambient motion | Before packing art, equipment sheets, or editing map scenery |
| [docs/PIXELLAB_PROMPTING.md](docs/PIXELLAB_PROMPTING.md) | PixelLab prompt formula, medieval material translation (incl. Magitech), `0★–3★` cues, 3-candidate gate, SFX prompts | Always read before writing any PixelLab prompt or generating art/SFX |
| [docs/MAP_EDITOR.md](docs/MAP_EDITOR.md) | Desktop `?editor` tools, `[id, x, row, scaleX?, scaleY?]` format, shadow tuning, authored stamps, `testSave` guard | Only when touching `editor.ts`, `placements.json`, `shadows.json`, or editor saves |
| [docs/BUILD_LOG.md](docs/BUILD_LOG.md) | Chronological archive of completed slices & commits (`2026-12-04` onward) | Only when checking historical decisions/regressions, or archiving finished `Current Work` |

---

## Core Concept & Endless Road

- **Premise:** Portrait-mode, top-down medieval fantasy RPG for mobile. You guide one faceless human — the **Bot** — north along an endless road. The Bot runs and fights autonomously while you manage equipment, target priority, ability timing, consumables, and camp stops. Losing a Bot matters because gear and choices turn a blank character into someone recognizable.
- **Start, Seamless Main Menu & Auto-Save (`Slice 9`):**
  - Cold launch loads once into the live 3D world behind a minimal **in-world Main Menu** (showing your saved Bot at their road/camp stretch, or a fresh boxer-clad Bot in the quiet launch clearing); tapping `Run` / `Continue` glides the menu away and transitions **smoothly straight into running with zero loading screen**.
  - Runs **auto-save** locally on checkpoints and wipe immediately on `0 Grace` permadeath (preserving the `2`-slot Cross-Bot Heirloom Stash, `[Open]` final slot cap). **Endless** is the primary mode — continuous road stretches with no timers or mandatory inter-section screens.
- **`Play` vs `Dev` mode (toggled in `MENU`):**
  - **`Play` (default):** Endless northbound auto-run and auto-combat via the unified canvas gesture router (`< 16px` short tap = container pickup in `Both/Tap`, else target-lock or ground-steer; `≥ 12px` drag = Loot Swipe in `Both/Swipe` keeping Bow draw). Out of combat, sparse single-tap gather pop-ups (plus axe-gated tree woodcutting) spawn automatically.
  - **`Play` starter loadout:** `Lv. 1`, naked (boxers) & **unarmed**; bag holds `1× Wooden Chest (0★)` and minimal fire-lighting fuel (`1× Firewood`, `5× Dry Grass`); `25G`, `0 Grace`, and all 3 HUD artifact slots empty.
  - **`Dev`:** Direct tap-to-move, unrestricted equipping anywhere, suppresses auto-pausing tutorial info popups (`#unlock-pop`), `Test Dummy` human rig, and `MENU → Load All Test Gear` (`1×` unenchanted copy of every equipment item + `999×` max-stack `Chaos Gems`, every loot/material/container, `250G`, `3 Grace`).
  - **Branch rule (`main` vs Great Plan):** Great Plan working branches auto-boot in `Dev` mode with the `Test Dummy` active; pushing/building on `main` automatically turns OFF default `Dev` mode (boots in `Play`) and disables the `Test Dummy`.
- **Jog vs Sprint pacing:**
  - Out of combat, the Bot and all NPCs/wildlife travel at **Jog** (`60%` of sprint: Bot base `55 px/s` jog vs `92 px/s` sprint).
  - Entering aggro/engage range shifts both the Bot and aggroing NPCs into **Sprint** (matching clip speed and footstep cadence); `SPD` scales Jog and Sprint proportionally.
- **World, PvE, Biomes & Bosses overview *(full specs in [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md) & [docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md))*:**
  - Rolling `3 × 1280×2048` (`2×`-wide, road width unchanged) ring with fresh per-Bot seeds, procedural terrain + modular static mini-locations (`Sakura`, SFW `Blood`, and `Undead` Forests queued), Weird Event Deck, and **`2/3`-way AFK-safe Crossroads** (`15s` Dark Souls reveal → `27.5s` location music).
  - **Bosses** (`≥ 2×64px`, 3-concept owner gate first) halt northbound auto-run until defeated and display a top-center pixel-art Boss HP HUD (`#boss-hud`) with subtly animated accessories.
  - **Water Terrain, Fishing & Survival Arenas:** Procedural **rivers** (with bridges/fords) & **ponds** support **Stardew Valley-style fishing** (`0★–3★` Fishing Rods); **Halls of Torment-style Survival Arenas** halt auto-run for `360°` horde waves with a 3-card **`Traits/Talents` Chooser**.
  - **Secrets, Lore & Seamless Cutscenes ([docs/LORE_STORY_AND_SECRETS.md](docs/LORE_STORY_AND_SECRETS.md)):** Off-road wilderness tells, chunk-local environmental puzzles, modular secret mini-locations, persistent cross-Bot Lore Codex, and skippable zero-load-screen in-engine 2.5D cutscenes.
  - Grounded creature strength (no invisible distance-level scaling), `2–3×` slower road ramp via species mix, pack `Count`, visually recolored **Mutations** (overhead mutation text), `18` custom V3 creature variants, and gear-scaled humanoids with `0.6s`-telegraphed weapon specials.
  - Armed kills drop **`0★–3★` Chests**; wildlife drops **`0★–3★` Loot Bags** (`50%` idle Bot auto-grab, `100%` via `Swipe/Tap`, opened in Inventory).
  - Mobile horde ceiling `[Experiment]`: up to `150` on-screen mobs + `500–600` pooled projectiles via `SpriteBatch`es and adaptive `ActorSheetPool ≤ 6`.
- **Time, 3D fog & cozy weather:**
  - Continuous `14m` cycle: `8m Day` (`2×` Night) → `1m orange Golden Hour Dusk` → `4m moonlit Night` (with dry-night fireflies) → `1m blue Dawn`.
  - World-anchored 3D mist (`Fog: Off / Low / Mid [default] / High`) is carved dynamically by lit campfires and bright VFX; clear sunny days stay fog-free, while cool blue-white daytime mist rolls in only on Cloudy/Rain/Storm days.
  - Organic 5-state weather (`Auto / Clear / Cloudy / Drizzle / Rain / Storm`) crossfades 3D rain streaks, ground puddle splashes, lightning flashes + delayed stereo thunder, and rain/wind ambience.

---

## Audio Direction (`game/experiment/audio.ts`)

- **Bespoke SFX, unarmed/beast separation & multi-sample variety:**
  - Every mechanic ships with tactile SFX (`2–4` round-robin samples via PixelLab `create_sound_effect`, `-36%` combat mix, `≤ 3 voices / 45ms` horde limiter).
  - **Unarmed fighters never play metallic/weapon swoosh SFX** (`3×` non-metallic air-whoosh & bare-fist/kick thuds).
  - **Weaponless beasts use multi-variant (`3×`) family-specific attack & being-hit (`hurtSfx`) samples** (fowl, livestock/boar, predator, spider, slime/fungal).
- **World & UI cues:** Audible proximity campfire crackle; spoken English Goblin Trader quips; Soulshot Gold Shots, Golden Potion, Rescue Strike thunder, fire ignition, coins, chests/loot bags, equip/combine/level chimes, physical crafting cues, and UI clicks.
- **Ambience-first & location music:** Continuous day/night/rain/storm loops and proximity fire crackle; soft lute/flute/strings play occasionally. Picking a **Crossroads** branch triggers a **Dark Souls location reveal + stinger after `15s` running**, followed `~12.5s` later (`27.5s`) by its unique chill track (e.g., war-like chill march for `Warlord's Pass`).
- **Strict Web Audio lifecycle:** Uses Web Audio API exclusively (no `HTMLAudioElement` background media session) and suspends/silences immediately on app switch, blur, screen lock/dim, or tab close.

---

## Visual, Build & Baseline Smoke Test Summary

- **Visual identity:** Semi-realistic warm HD pixel art, top-down front 3/4 view, blank-headed humans sharing one `64px` (`96×96` cell) 8-dir body/rig (`e4c8a309-ec5d-464e-a370-4436361e1f7d`). See [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md) and [docs/PIXELLAB_PROMPTING.md](docs/PIXELLAB_PROMPTING.md).
- **Engine & deploys:** Babylon.js WebGL 2 (`game/experiment/`). `npm run phone` serves LAN port `4173` (close `npm run dev` first). Pushing `main` deploys `/` (`https://orbital-spider.github.io/botrun-2d/`) and `/library/`. See [ARCHITECTURE.md](ARCHITECTURE.md).
- **Baseline playable smoke test:** Lobby → `Run` → encounter → intervene → earn wearable gear → equip at camp → verify sprite alignment while running/attacking (gloves expose alignment best) → test both `0 HP` outcomes (`Grace ≥ 1` revival vs `0 Grace` permadeath).

---

## Open Questions & Deferred Ideas

- **Open (`[Open]`):**
  - Balance & tuning: exact `EPB` curve & mutations, Flask/Lantern upgrade prices, loot/chest odds & pack gold, star stat steps & 4-stat parent/child scaling, `Food Regen` rates & `Well Fed` duration, fire burn times, `Chaos Gem` `+1..+3` stats, workbench recipes/yields, `Divine Rescue` Boss damage cap, Cross-Bot Heirloom Stash slot cap, and prod camera size.
  - Naming & meta: bow `1★–3★` names and Grace revival HP/position.
- **Deferred / Post-Great-Plan Roadmap (`[Deferred]` — Explicitly Waiting):**
  - **`5★` item star-combines:** Waiting until post-Great-Plan (star combines stay capped at `3★` for now).
  - **Online Multiplayer (waiting until after core mechanics & balancing):**
    - **Dark Souls-style road invasions** (invading / being invaded on the endless road).
    - **Pokémon-style Bot Battles** (dueling another player's Bot).
  - **Herbalism & Herb Alchemy (`[Deferred]`):** Backburnered from Slice 10 while core semi-realistic Material Refining, Gear Forging, and `Back`/`Wings` take priority.
  - **Sprite normal maps:** Waiting until post-Great-Plan.
  - **Post-Great-Plan code refactor:** After Great Plan Slices 8–18, split GPU batchers out of `spawner.ts`, extract CSS from `index.html`, and cleanly separate serializable Bot/combat simulation from Babylon rendering/DOM ahead of multiplayer.
  - **Not current design:** Timed rounds, competitive ranked ladders, node maps, and cross-weapon-type fusion.

---

## Current Work

**Great Plan Slices 1–10 complete ([docs/BUILD_LOG.md](docs/BUILD_LOG.md)); Slice 10 ready for owner playtest (`2026-12-19`).**

- **Built in Slice 10 (3D `Back` & Multi-Plane `Wings`, Biome Forge Camps & Dual-Mode Material Refining Workbench):**
  - **Simultaneous Volumetric 3D `Back`, `Wings` & Weapons (`back-cards.ts`, `weapon-cards.ts`, `spawner.ts`, `fire.ts`, `audio.ts`):**
    - Packed `31` owner-picked sprites (`11` Capes, `4` Quivers, `4` Packs, `12` Mu-inspired Wings) into `1` `512×512` atlas (`0` extra draw calls) with volumetric 3D thickness across Weapons (3-slice bevel), Capes (inner lining + side/bottom hems), Wings (3-slice plumage + top ridge), and Quivers/Packs (4-slice depth).
    - **Wings & Flight Polish:** Scaled up `0★–1★` spans, boosted `SPD` + direct `Move Speed` (`+8/+15/+24/+34`); `2★–3★` Wings levitate the Bot on frozen forward-leaning mid-flight run poses (`col 3` glide / `col 1` fast-flight dash), scale flap speed continuously with velocity + subtle `95ms`-swell airy wing-whoosh SFX, and emit a `2`-color Lantern-like glow carving fog.
    - **Enchanted Particle Trails (`enchant-trails.ts`):** All `+1`/`+2`/`+3` equipped gear (Weapons, Wingtips, Cape hems, Quivers/Packs, and all `6` Worn Armor slots) leave a `1`-draw-call tier-scaled colored particle wake (`+1` Cyan → `+2` Violet-Magenta → `+3` Abyssal Crimson/Violet/Gold, denser & longer per tier).
  - **Biome Variety, Sparse Desert Islands & Zero-Stutter 60 FPS Streaming (`ground.ts`, `prefabs.ts`, `world.ts`, `main.ts`, `weather.ts`, `back-cards.ts`, `enchant-trails.ts`, `fire.ts`):**
    - Imported **`52` owner-approved PixelLab biome sprites (`18` new families)** into `library.json` + `footprints.json`, replacing temperate fallbacks across `Desert` (open sparse wind-rippled sand + `5–6` lush oasis/outcrop "islands of richness"), `Snow`, and `Undead`.
    - Eliminated steady-state mobile bottlenecks: zero-GC `6×2` capes + 2-slice wings + subarray VBO uploads, non-caster tiny pebbles/twigs, clear-day fog gating, and pooled campfire particles.
    - Eliminated chunk-loading & UI stutters: pre-compiled Dual-Slot `SceneryAtlas` (`128`-row DMA swaps), `8`-row `Uint8Array` ground streamer, idle lookahead, **virtualized `<= 45`-cell Bag grid** + live animated WebGL2 Hero Mirror, **equipped-only `5×2` Chaos Enchanting UI** (above-HUD safe zone, zero `backdrop-filter`/scrollbar), **global particle cap (`220` / `110` busy)** w/ multi-item trail normalization, and **anti-repeat biome scatter** (`VarietyPicker`, calmed Undead clutter).
    - **Drop & Craft Economy:** `0★` simple capes & `0★–3★` Wings (`Chaos Gems`, `Grace Feathers`, `Sacred Essence`, `Aether Quartz`, `Gold Dust`, `Feathers`) are craftable; `2★–3★` Grand Capes & Wings drop from Bosses (star-scaled by Boss level) and theme-matched Rare Monsters (Golden/Mutated/Leaders), excluded from ordinary Trader stock.
  - **Quiver Reservoir, Pack Capacity & Persistence (`state.ts`, `save.ts`, `inventory.ts`, `combat.ts`, `hud.ts`, `weapon-cards.ts`, `main.ts`):**
    - Quivers hold `200/320/460/650` arrows outside Bag slots + `15–35%` Arrow Saver + inspect-card `Load Bag Arrows` + Auto-Save/Stash persistence; Packs add `+25..+85` Bag capacity & `+1/+2` gather/chop/mine yield.
    - Shrine prayers award `1–2× Raw Aether Quartz`; `Dev` mode suppresses tutorial popups and equips showcase `back-cape-2` + `wings-seraph-2` in `Load All Test Gear`.
  - **Biome-Themed Camp Sizes & Field Forges (`prefabs.ts`, `director.ts`, `world.ts`, `starter-haven.json`):** `29` biome camp/forge/workbench props across `Temperate`, `Desert`, `Snow`, and `Undead`; camps roll `small` (Bivouac), `medium` (Wayfarer + Workbench), or `large` (Hub + Biome Field Forge w/ Forge pity), plus a starter Workbench & Field Forge in `starter-haven.json`.
  - **Bite-Sized `[ CRAFT ]` & `[ REFINE ]` Workbench (`refining.ts`, `crafting.ts`, `camp.ts`):**
    - Opens with two tall (`92px`) iconic **`CRAFT`** & **`REFINE`** buttons → zero-scrollbar grids (`2×3` Craft cards by category / `3×4` Refine tiles) → focused single-recipe card (`50px` action button, smart `Refine <Mat> →` round-trip) → distraction-free `132px` mini-game arena.
    - Confirmed **Per-Material Refining Mini-Games** (*Whittle* swipes, *Knap* strikes, *Bellows* heat) across `12` recipes feeding Arrows, `Quiver Refill (+100)`, pill `Gold Shots (×15/×18)`, and `0★` Cloth/Leather/Forge-Metal/Back gear.
- **Previous Milestones (`Slices 1–9`):** Full archive in [docs/BUILD_LOG.md](docs/BUILD_LOG.md).
- **Next ([docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md)):**
  - *Slice 11 (next after Slice 10 playtest):* Water Terrain (Rivers, Bridges/Fords & Ponds), Pond Assets, `0★–3★` Fishing Rods & Stardew Valley-Style Fishing (`fishing.ts`).
  - *Slices 12–18:* Shields & Elemental Staffs → Bosses & Forest Biomes → Survival Arena & `Traits/Talents` → Secrets/Puzzles → Expanded Melee/Bows/Crossbows → Black-Powder & Magitech → Lore, Story & Cutscenes.
