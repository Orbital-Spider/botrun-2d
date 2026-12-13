# Botrun 2D — Core Design Spine

Owner's latest decisions override older notes. Untagged rules are **confirmed current design**; unconfirmed items are tagged `[Open]`, `[Proposal]`, `[Experiment]`, or `[Deferred]`.

> **Spine & Chunk Architecture:** This file is the **lightweight core spine** — high-level loop, audio/visual identity, open questions, and active work. Detailed rules live in focused `docs/*.md` files (listed in the Document Router below) so every doc stays **easy to skim** (target `6–20 KB`, ceiling `32 KB` / `500 lines`, atomic bullets well under `500 chars/line`). State each rule in **one** owning doc only.

## Document Router (Read on Demand)

| Document | Scope | When to read |
| :--- | :--- | :--- |
| `BOTRUN_DESIGN.md` *(this spine)* | Premise, `Play`/`Dev` modes, pacing, time/weather, audio, open questions, `Current Work` | Always read first before planning or changing gameplay, progression, or UI |
| [docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) | **Active 8-slice checklist** (`[ ]`/`[x]` state, 9 continuity guardrails, Slice 7–8 specs) | **Always read when asked to "do the great plan" or "next slice"** — build 1 slice, mark `[x]`, stop for eval |
| [docs/COMBAT_AND_STATS.md](docs/COMBAT_AND_STATS.md) | Weapons, bows, `W1`/`W2` skills, Parry `COUNTER` QTE, 4-stat engine, loot/combine/enchant laws, death & Grace | When working on combat, bows, skills, stats, enchanting, artifacts, Grace revival, or level-up VFX |
| [docs/CAMP_AND_CRAFTING.md](docs/CAMP_AND_CRAFTING.md) | Camp rest/lighting, `#camp-actions`, Lantern, cooking, `3s` Food Regen/`Well Fed`, workbench crafting, gathering & woodcutting | When working on camps, fires, Lantern, cooking, food buffs, crafting, world gathering, or woodcutting |
| [docs/UI_AND_HUD.md](docs/UI_AND_HUD.md) | Left-docked portrait Inventory, Trader shop/sell/`Mark Sell`, lower HUD 7-button row, tooltips, SP picker & toasts | When working on `inventory.ts`, `hud.ts`, `index.html`, Trader UI, tooltips, or HUD layout |
| [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md) | Seamless `2×`-wide 3-chunk road, biomes, Crossroads, `EPB` progression, NPC specials, `0★–3★` chests/bags, `150`-mob horde caps | When working on terrain/road gen, biomes, Crossroads, `EPB` spawning, mutations, containers, or horde batching |
| [docs/ITEMS_AND_CREATURES.md](docs/ITEMS_AND_CREATURES.md) | Creature/variant drop table, `0★–3★` Cloth/Leather/Metal & weapons catalog, 70% scrap matrix, chests, recipes | When adding or tuning mobs, items, loot odds, scraps, gear tiers, buffs, or recipes |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module layout, Babylon.js camera/lighting/shadow/batching invariants, dev server & deploy handoff | Before modifying TypeScript code, shaders, rendering, or builds |
| [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md) | Visual identity, `/library/` style markers, 5–6 clip human animation budget, scenery & ambient motion | Before packing art, equipment sheets, or editing map scenery |
| [docs/PIXELLAB_PROMPTING.md](docs/PIXELLAB_PROMPTING.md) | PixelLab prompt formula, medieval material translation (incl. Magitech), `0★–3★` cues, 3-candidate gate, SFX prompts | Always read before writing any PixelLab prompt or generating art/SFX |
| [docs/MAP_EDITOR.md](docs/MAP_EDITOR.md) | Desktop `?editor` tools, `[id, x, row, scaleX?, scaleY?]` format, shadow tuning, authored stamps, `testSave` guard | Only when touching `editor.ts`, `placements.json`, `shadows.json`, or editor saves |
| [docs/BUILD_LOG.md](docs/BUILD_LOG.md) | Chronological archive of completed slices & commits (`2026-12-04` onward) | Only when checking historical decisions/regressions, or archiving finished `Current Work` |

---

## Core Concept & Endless Road

- **Premise:** Portrait-mode, top-down medieval fantasy RPG for mobile. You guide one faceless human — the **Bot** — north along an endless road. The Bot runs and fights autonomously while you manage equipment, target priority, ability timing, consumables, and camp stops. Losing a Bot matters because gear and choices turn a blank character into someone recognizable.
- **Start & primary mode:** A new game opens in a quiet launch area with one blank-faced Bot in beige boxer shorts (`Run` and `Inventory`). `Run` transitions smoothly onto the road. **Endless** is the primary mode — continuous road stretches with no timers or mandatory inter-section screens.
- **`Play` vs `Dev` mode (toggled in `MENU`):**
  - **`Play` (default):** Endless northbound auto-run and auto-combat via the unified canvas gesture router (`< 16px` short tap = container pickup in `Both/Tap`, else target-lock or ground-steer; `≥ 12px` drag = Loot Swipe in `Both/Swipe` keeping Bow draw). Out of combat, sparse single-tap gather pop-ups (plus axe-gated tree woodcutting) spawn automatically.
  - **`Play` starter loadout:** `Lv. 1`, naked (boxers) & **unarmed**; bag holds `1× Wooden Chest (0★)` and minimal fire-lighting fuel (`1× Firewood`, `5× Dry Grass`); `25G`, `0 Grace`, and all 3 HUD artifact slots empty.
  - **`Dev`:** Direct tap-to-move, unrestricted equipping anywhere, and `MENU → Load All Test Gear (×3)` (`3×` of every gear piece in `ITEMS` for full combine testing, every loot/material/container + upcoming items like `Chaos Gem`, expanded bag headroom, `250G`, `3 Grace`).
- **Jog vs Sprint pacing:**
  - Out of combat, the Bot and all NPCs/wildlife travel at **Jog** (`60%` of sprint: Bot base `55 px/s` jog vs `92 px/s` sprint).
  - Entering aggro/engage range shifts both the Bot and aggroing NPCs into **Sprint** (matching clip speed and footstep cadence); `SPD` scales Jog and Sprint proportionally.
- **World, PvE & Horde overview *(full specs in [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md))*:**
  - Rolling `3 × 1280×2048` (`2×`-wide, road width unchanged) ring with fresh per-Bot seeds from `Ch. 0`, `Grasslands → Forest → Randomized`, Weird Event Deck, and **`2/3`-way AFK-safe Crossroads** (`15s` Dark Souls reveal → `27.5s` location music).
  - Grounded creature strength (no invisible distance-level scaling), `2–3×` slower road ramp via species mix, pack `Count`, visually recolored **Mutations** (overhead mutation text), `18` custom V3 creature variants, and gear-scaled humanoids with `0.6s`-telegraphed weapon specials.
  - Armed kills drop **`0★–3★` Chests**; wildlife drops **`0★–3★` Loot Bags** (`50%` idle Bot auto-grab, `100%` via `Swipe/Tap`, opened in Inventory).
  - Mobile horde ceiling `[Experiment]`: up to `150` on-screen mobs + `500–600` pooled projectiles via `SpriteBatch`es and adaptive `ActorSheetPool ≤ 6`.
- **Time, 3D fog & cozy weather:**
  - Continuous `10m` cycle: `4m Day` → `1m orange Golden Hour Dusk` → `4m moonlit Night` (with dry-night fireflies) → `1m blue Dawn`.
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
  - Expanded camp crafting (**craftable Gold Shots**, **craftable basic Cloth gear**).
  - Balance & tuning: exact `EPB` curve & mutations, Flask/Lantern upgrade prices, loot/chest odds & pack gold, star stat steps & 4-stat parent/child scaling, `Food Regen` rates & `Well Fed` duration, fire burn times, `Chaos Gem` drops/UI/`+1..+3` odds & stats, and prod camera size.
  - Naming & meta: bow `1★–3★` names, Grace revival HP/position, and cross-Bot inheritance/stash.
- **Deferred / Post-Great-Plan Roadmap (`[Deferred]`):**
  - **Post-Great-Plan code refactor:** After Slices 7–8, split GPU batchers out of `spawner.ts`, extract CSS from `index.html`, and cleanly separate serializable Bot/combat simulation from Babylon rendering/DOM.
  - **Late-stage Online Multiplayer (after core mechanics & balancing):**
    - **Dark Souls-style road invasions** (invading / being invaded on the endless road).
    - **Pokémon-style Bot Battles** (dueling another player's Bot).
  - **Content & tech deferrals:** `5★` gear combine (capped at `3★` now); Mid-grade **Leather** (`0★–3★`) & High-grade **Metal** (`0★–3★`) armor + **Skeletons** & new biome art (Slice 8 / PixelLab quota); optional extra human body attack clips (superseded if Slice 7 3D weapon cards cover swings); sprite normal maps.
  - **Not current design:** Timed rounds, competitive ranked ladders, node maps, and cross-weapon-type fusion.

---

## Current Work

**Great Plan Slices 1–6 complete ([docs/BUILD_LOG.md](docs/BUILD_LOG.md)); Slice 5 pushed (`a5e1fca`); Slice 6 + Round-2 refinements awaiting playtest (`2026-12-11`–`12-12`).**

- **Built in Slice 6 (+ `2026-12-12` polish):**
  - `2×`-wide `3 × 1280×2048` ground ring, per-Bot roads, `15s` `#location-reveal` → `27.5s` branch music.
  - Edge-trigger Camp Rest with free walk & auto-exit, `#camp-actions` pyramid (`Trade` hides `Equip`).
  - `2×`-brighter `Improvised Lantern` (tutorial popup + gold radial BG + `Lard` fuel) and consumable `Gold Shots` (`×5` for `20G`).
  - Locked eating + tap-cancel + continuous crunch SFX, right-vertical SP picker, `18` V3 mob variants + Bandit skin tones, and fixed overhead nameplate UV batching.
- **Art status (Phase 1 100% complete):** All `32×32` loot & `0★–3★` weapon inventory icons (`Club`, `Dagger`, `Hammer`, `Mace`, `Axe`, `Sword`, `Trident`, `Bow`, `Raw Chicken`, `Egg`, `Chaos Gem`) are saved & wired (`0` placeholders); Chaos Gem shader (`Abyssal Vortex`), all 4 animated empty-string `2H` Bow draw sheets (`0★–2★` `48×48`, `3★` `64×64`), and all 4 `64×64` `2H` Trident world sprites are locked for Slice 7.
- **Next ([docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md)):** `Slice 7` 3D Floating Weapon Cards & `+1..+3` Chaos Gem Enchanting (or Phase 2 art: `8`-dir Skeleton PoC, Leather/Metal armor & Ore Veins under `3`-candidate gate) → `Slice 8` Multi-Biome Streaming, Skeletons, Leather/Metal & Ore Mining.
