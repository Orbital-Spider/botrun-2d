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
| [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md) | Seamless `2×`-wide 3-chunk road, Crossroads, `EPB` progression, NPC specials, `0★–3★` chests/bags, `150`-mob horde caps | When working on terrain/road gen, Crossroads, `EPB` spawning, mutations, containers, or horde batching |
| [docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md) | Boss fights (`auto-run` halt, `≥2×64px`, `#boss-hud`, 2-concept pixel gate), Biome catalog (`Undead` first, `Sakura`, SFW `Blood`), static mini-locations & Grave Robbing | When working on Bosses, `#boss-hud`, new Biomes, modular static mini-location stamps, or Grave Robbing |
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
  - **`Dev`:** Direct tap-to-move, unrestricted equipping anywhere, `Test Dummy` human rig, and `MENU → Load All Test Gear (+0..+3)` (`1×` of every equipment type & star at each enchant level `+0..+3`, every loot/material/container + `25× Chaos Gems`, expanded bag headroom, `250G`, `3 Grace`).
  - **Branch rule (`main` vs Great Plan):** Great Plan working branches auto-boot in `Dev` mode with the `Test Dummy` active; pushing/building on `main` automatically turns OFF default `Dev` mode (boots in `Play`) and disables the `Test Dummy`.
- **Jog vs Sprint pacing:**
  - Out of combat, the Bot and all NPCs/wildlife travel at **Jog** (`60%` of sprint: Bot base `55 px/s` jog vs `92 px/s` sprint).
  - Entering aggro/engage range shifts both the Bot and aggroing NPCs into **Sprint** (matching clip speed and footstep cadence); `SPD` scales Jog and Sprint proportionally.
- **World, PvE, Biomes & Bosses overview *(full specs in [docs/WORLD_AND_PVE.md](docs/WORLD_AND_PVE.md) & [docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md))*:**
  - Rolling `3 × 1280×2048` (`2×`-wide, road width unchanged) ring with fresh per-Bot seeds, procedural terrain + modular static mini-locations (`Sakura`, SFW `Blood`, and `Undead` Forests queued), Weird Event Deck, and **`2/3`-way AFK-safe Crossroads** (`15s` Dark Souls reveal → `27.5s` location music).
  - **Bosses** (`≥ 2×64px`, 3-concept owner gate first) halt northbound auto-run until defeated and display a top-center pixel-art Boss HP HUD (`#boss-hud`) with subtly animated accessories.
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

**Great Plan Slices 1–7 complete ([docs/BUILD_LOG.md](docs/BUILD_LOG.md)); Slice 7 + `2×` Lantern Radius ready for owner playtest (`2026-12-17`).**

- **Built in Slice 7 (+ `2×` Lantern Radius + Dev Weapon Sandbox):**
  - *Branch-gated Dev playtest default:* Great Plan branches boot in **`Dev`** mode (`MENU` can still switch to `Play`) with the unkillable, non-attacking **`Test Dummy`** rig and `Load All Test Gear (+0..+3)` (`1×` per item/star at `+0..+3`); pushing/building on **`main`** turns both OFF (`Play` mode, no dummy).
  - `2×` Overall Lantern Radius (`276 / 316 / 356 / 392 px` across radius tiers; `216 px` clamp in `fire.ts`).
  - **3D Floating Weapon Cards (`weapon-cards.ts`):** `512×512` packed atlas rendered in `1` visible + `1` `SHADOW_ONLY` draw call for all armed humans (frame-locked `8×7` `1H` quads parallel to facing/run direction, `2H` cross-body front carry + alternating sweep/lunge basics, right-hand `45°`/`40°`-canted 3D Bows + coplanar nocked arrows, bare-fist jab suppressed when armed, crisp white blade-tip swooshes, and `+2`/`+3` sparks).
  - **`+1..+3` Chaos Gem Enchanting:** Works anywhere via tapping a Chaos Gem or Hold-to-Inspect `✨ Enchant`; `80% / 55% / 32%` (+ Luck on `+3`) with fail-reset to `+0`, same-enchant-only 3-of-a-kind combining, per-armor-piece alpha-tagged `EnchantArmorPlugin` (zero skin bleed), `WeaponEnchantPlugin`, `AbyssalVortexPlugin`, forge/shatter SFX, and `25×` gems in Dev Test Gear.
- **Art status (Phase 1 complete + Boss/Undead static picks shelved):**
  - *Shelved (`[Deferred]`):* `38` owner-picked static Boss, `8`-dir Skeleton (`415ecdec`), `#boss-hud`, and Undead Forest assets are shelved in `art-drafts/shelved-bosses-and-undead/` ([docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md) — unpicked deleted, not implemented yet).
- **Next ([docs/GREAT_PLAN_SLICED.md](docs/GREAT_PLAN_SLICED.md) & [docs/BIOMES_AND_BOSSES.md](docs/BIOMES_AND_BOSSES.md)):** Owner playtest of Slice 7 → `Slice 8` Dual-Atlas Multi-Biome Streaming, `8`-dir Skeletons (`415ecdec`, `Lead Jab`), `0★–3★` Leather/Metal Armor (`3`-Candidate Gate) & Ore Mining → Bosses & `Sakura / Blood / Undead` Forest expansion.
