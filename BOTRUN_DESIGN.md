# Botrun 2D — Core Design Spine

Owner's latest decisions override older notes. Untagged rules are **confirmed current design**; unconfirmed items are tagged `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`.

> **Spine & Chunk Architecture:** This file is the **lightweight core spine** — high-level loop, audio/visual identity, open questions, and active work. Detailed rules live in focused `docs/*.md` files (listed in the Document Router below) so every doc stays **easy to skim** (target `6–20 KB`, ceiling `32 KB` / `500 lines`, atomic bullets well under `500 chars/line`). State each rule in **one** owning doc only.

## Document Router (Read on Demand)

| Document | Scope | When to read |
| :--- | :--- | :--- |
| `BOTRUN_DESIGN.md` *(this spine)* | Premise, `Play`/`Dev` modes, pacing, time/weather, audio, open questions, `Current Work` | Always read first before planning or changing gameplay, progression, or UI |
| [docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) | **Active 18-slice checklist** (`[ ]`/`[x]` state, 10 continuity guardrails, Slices 9–18 specs) | **Always read when asked to "do the great plan" or "next slice"** — build 1 slice, mark `[x]`, stop for eval |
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
  - Runs **auto-save** locally on checkpoints and wipe immediately on `0 Grace` permadeath (preserving only the Cross-Bot Heirloom Stash `[Open]` slot cap). **Endless** is the primary mode — continuous road stretches with no timers or mandatory inter-section screens.
- **`Play` vs `Dev` mode (toggled in `MENU`):**
  - **`Play` (default):** Endless northbound auto-run and auto-combat via the unified canvas gesture router (`< 16px` short tap = container pickup in `Both/Tap`, else target-lock or ground-steer; `≥ 12px` drag = Loot Swipe in `Both/Swipe` keeping Bow draw). Out of combat, sparse single-tap gather pop-ups (plus axe-gated tree woodcutting) spawn automatically.
  - **`Play` starter loadout:** `Lv. 1`, naked (boxers) & **unarmed**; bag holds `1× Wooden Chest (0★)` and minimal fire-lighting fuel (`1× Firewood`, `5× Dry Grass`); `25G`, `0 Grace`, and all 3 HUD artifact slots empty.
  - **`Dev`:** Direct tap-to-move, unrestricted equipping anywhere, `Test Dummy` human rig, and `MENU → Load All Test Gear` (`1×` unenchanted copy of every equipment item + `999×` max-stack `Chaos Gems`, every loot/material/container, `250G`, `3 Grace`).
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
  - **Sprite normal maps:** Waiting until post-Great-Plan.
  - **Post-Great-Plan code refactor:** After Great Plan Slices 8–18, split GPU batchers out of `spawner.ts`, extract CSS from `index.html`, and cleanly separate serializable Bot/combat simulation from Babylon rendering/DOM ahead of multiplayer.
  - **Not current design:** Timed rounds, competitive ranked ladders, node maps, and cross-weapon-type fusion.

---

## Current Work

**Great Plan Slices 1–8 complete ([docs/BUILD_LOG.md](docs/BUILD_LOG.md)); Slice 8 ready for owner playtest (`2026-12-18`).**

- **Built in Slice 8 (Multi-Biome Streaming, Skeleton, Leather/Metal Armor, Ore Mining & Mobile Anti-Dim):**
  - **Dual-Atlas Multi-Biome Streamer (`world.ts`, `ground.ts`, `director.ts`, `prefabs.ts`):** `SceneryAtlas ≤ 2` LRU (`Current` + `Incoming` with full `.dispose()`), `768px` dithered biome border crossfades across `Temperate`, `Desert`, `Snow`, and `Undead` (`34` new biome/mining props, `161` total), plus a Dev-only `#dev-biome` switcher.
  - **Biome Weather Modes (`weather.ts`):** Smooth biome transitions — `Desert` windblown amber sand/dust (no wet splashes), `Snow` continuous 3D snowflakes & cold mist, and `Undead` low crypt fog carved dynamically by lit campfires & the `2×` Lantern.
  - **Standalone `8`-Dir Default `Skeleton` (`./mobs/skeleton.png`):** Owner-picked `Skeleton Crypt B` (`415ecdec`, `20×8`, `9` bone SFX + bone-chip VFX) wired into `SHARED_MOB_KINDS` (~40% weight in `Undead`); pre-dressed equipped Skeleton variations remain `[Deferred]`.
  - **`0★–3★` Leather & Metal Armor (`48` Worn Sheets + `48` Icons):** All `24` Leather & `24` Metal armor pieces live across Bag, Trader, Chests, `Cloth → Leather → Metal` Bandit `EPB` Virtual Shopper, `70%` scrap drops, and Dev `Load All Test Gear` (`1×` per gear item + `999×` Chaos Gems). Future worn armor pickers keep the confirmed **`2`-variant `Front/SE/Side/Back` gate** before `3`-clip `dress_animation`.
    - *Slice 8 visual polish (`2026-12-18`):* `3★` Leather darkened to charcoal-black (`0` gens), `3★` Metal icons desaturated (zero red), `0★` Leather Shoulders `Running South` stabilized, `0★` Leather Gloves (`84f95f60`) & `0★` Metal `Scrap-Iron Breeches` (`309f9fac`) redressed, and all `8` revised armor icons installed.
  - **"Peck-the-Vein" Fracture-Seam Ore Mining (`mining.ts`, `#mine-pop`):** Pickaxe-gated via no-star `Miner's Pickaxe` (`weapon-pickaxe`, pulled from roadside `prop-pickaxe-rock` or Trader `MISC`).
    - `Iron` (`6`), `Bronze` (`9`), and `Gold-Quartz` (`12`) veins run a `4`-node peak-glint seam mini-game (`+2` Crit / `+1` Chip / `-1` Bounce, `0★–3★` Hammer `+1/+2` bonus ore, Gold-Quartz `Chaos Gem` roll) and shatter into `prop-vein-rubble-{a,b,c}` with `mine_pick`/`vein_shatter` SFX.
  - **Idle-Game Mobile Anti-Dim (`main.ts`):** Tandem `Screen Wake Lock API` + in-`<main>` `70%`-viewport `3.2s` silent-AAC `NoSleep` `<video>` (`4s` heartbeat, synchronous gesture unlock, stays inside Fullscreen Top Layer, never drops on transient `blur`, releases immediately on `visibilitychange` hidden / `pagehide`).
  - **Post-Slice-8 Polish (`2026-12-18`):** `14m` (`8m Day / 4m Night`) day-night cycle, cold-to-lit fireplace atlas/fog-carving fix, and Dev-only `1px`-granular integer-texel `Zoom` & `Creature Scale` (`All`/`Mobs` + pinnable live HUD tuner).
  - *Shelved (`[Deferred]` for Slice 13):* Bosses, `#boss-hud`, Undead mobs, and modular Graveyards / Grave Robbing remain shelved in `art-drafts/shelved-bosses-and-undead/` ([docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md)).
- **Next ([docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md)):**
  - *Slice 9 (next after playtest):* Seamless In-World Main Menu (Zero-Load-Screen Transition) & Auto-Save / Load (+ Permadeath Wipe & Cross-Bot Heirloom Stash).
  - *Slices 10–18:* Camp Crafting/Alchemy/`Back`/`Wings` → Water & Stardew Fishing → Shields & Elemental Staffs → Bosses & Forest Biomes → Survival Arena & `Traits/Talents` → Secrets/Puzzles → Expanded Melee/Bows/Crossbows → Black-Powder & Magitech → Lore, Story & Cutscenes.
