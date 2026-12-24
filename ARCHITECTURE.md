# Botrun 2.5D — Architecture & Invariants

Keep this file comfortably under `32 KB` / `500 lines` with crisp, scannable bullets (`< 500 chars/line`). Design rules live in [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md) and its domain `docs/*.md`; art/PixelLab rules in [docs/ART_AND_PIXELLAB.md](docs/ART_AND_PIXELLAB.md); editor tools in [docs/MAP_EDITOR.md](docs/MAP_EDITOR.md).

---

## Module & Asset Layout

### Core Loop & Procedural World
- `game/experiment/main.ts` — slim orchestrator (`?editor` lazy-loads `editor.ts` in dev only): loading bar, seamless in-world `#main-menu` (`menuCamBlend` + zero-load-screen launch), Auto-Save checkpoints (`260ms` debounced on chunk cross) & safe reload, mobile fullscreen, world/system bootstrap, shader pre-warm, Crossroads, input router, `Play`/`Dev` loop & `__botrunPerf`:
  - Seamless 3-chunk road ring with idle-frame `precomputedAheadCache` lookahead, 1-frame deferred ahead entity spawn, and silent `Z`-rebase (`hero.z >= 20,000`).
  - Tandem anti-dim keep-awake: `Screen Wake Lock API` + in-`<main>` `70%`-viewport `3.2s` silent-AAC `NoSleep` `<video>` (`4s` heartbeat, synchronous gesture unlock, suspended on `visibilitychange`/`pagehide`, never on transient `blur`).
- `game/experiment/{rng,director}.ts` & `game/experiment/data/{prefabs,authored-stamps}.ts`:
  - `rng.ts` — `Mulberry32` + `nextDistinctRunSeed` PRNG.
  - `director.ts` — per-Bot `1280×2048` `ChunkPlan` generator (`C1` meandering road, `2/3`-way Crossroads + seam tapers, `Grasslands → Meadow/Woodland/Forest →` seeded 2-chunk shuffle-bag macro-pockets across `desert`/`snow`/`undead`/`forest`/`woodland` + Dev `biomeOverride`, Camp pity floor, Weird Event Deck).
  - `prefabs.ts`, `starter-haven.json` & `authored-stamps.ts` — hand-authored Runner's Hub (`starter-haven.json`, editable on PC via `?editor=haven`), footprint-guarded camps/colonies, multi-biome flora/ore/pickaxe-rock stamping (`temperate`/`desert`/`snow`/`undead`), and `?editor` area/chunk stamps.
- `game/experiment/world.ts` — Babylon WebGL 2 engine, 45° ortho camera, integer scale stepper (`360×675`), `3 × 1280×2048` `DynamicTexture` ring (`2048×2048` ground-only sun shadows, campfire manager, Z-band buckets, contour casters, silent `Z`-rebase; `?editor` keeps `640×3648`):
  - Time-budgeted `8`-row (`<= 1.1ms/frame`) zero-canvas `Uint8Array` `texSubImage2D` ground streamer + `64`-prop/frame `O(1)` mount + single-pass in-place bucket eviction + `(chunkId, localNodeIdx)` harvest (`pickaxe`, `ore_vein` → `swapVeinToRubble`, `fishing_rod`, `fishing_spot` w/ `3` charges, 3D tree topple) & `24%` tree fade.
  - **Water Decks, Shoreline Sliding & `WaterShimmerBatch`:** Flat walkable `prop-river-bridge` / `prop-river-ford` / `prop-pond-dock` decks (`receiveShadows` on timber decks), `50%`-opacity `fishing_spot` (`alphaCutOff = 0`) + Floating Debris tagging (`spotKind`/`isRiverSpot`), `resolveWaterWalkable()`, and unlit white-emissive `1`-draw-call `WaterShimmerBatch` glints.
  - **Persistent Pre-Compiled Dual-Slot Biome Streamer (`SceneryAtlas ≤ 2`):** two `2048×1024` GPU slots pre-compiled at boot (`0` mid-run shader compiles) packing `<= 80×80` non-tree/non-contour props into pre-baked flipped RGBA buffers streamed in `128`-row `texSubImage2D` slices (subarray VBO uploads, reused `BoundingInfo`, honoring `noAmbient: true`).
- `game/experiment/ground.ts` — time-sliced `1280×2048` 2D world-UV ground painter (`paintChunkSlice` + zero-canvas Y-flipped `paintChunkSliceToRgbaFlipped` with `O(1)` road outer/interior & `normCoreSq` camp SDF fast-paths and fused `8.8` fixed-point glaze/canopy tint) + dynamic `road(row)` / `pathRadius(row)` (`640×3648` `paint` for `?editor`):
  - Clean `64×64` `Uint32Array` micro-grain tiles across `temperate`, `desert`, `snow`, and `undead`, aperiodic sand ripples/snowdrifts/crypt soil, **`768px` FBM+dither biome crossfades**, 2D world-UV meandering **rivers, ponds/lakes & river-fed tributaries** (`evalTributaryDist` smooth-min SDF union + `registerWaterGroundTiles` `64×64` Pro Wang sheets), eroded shoulders, wagon ruts, camp clearings, and 360° grass overhangs.

### State, Stats, Bag & MMO Data Registries
- `game/experiment/state.ts` — `RunState`, `Actor` (shared `actorStats`, runtime `stun`/`slow`/`dot` timers, `specialCast`, `mutation`, `isTreasureMob`), `ParryQteState` (`1.05s` `COUNTER!` window, `6.5s` horde CD), `BUFF_DEFS` (`haste`, `pwr`, `invuln`, `food_regen`, `well_fed`), `3.0s` eating channel, `O(1)` `getLiveHeroStats` cache, and reset helpers.
- `game/experiment/stats.ts` — shared 4-stat parent/child engine (`computeActorStats`/`computeHeroStats`, `+3 SP/lvl`) with all 8 expanded children (`CCchance`, `PierceCount`, `CCduration`, `EfctChance`, `CCbreak`, `CastSpeed`, `EfctDuration`, `AbilityRegen`) and melee-weapon-gated `ParryChance`.
- `game/experiment/bag.ts` — slot-based `Bag` (`BagSlot` `{ uid, id, qty, meta? }`, `DEFAULT_BAG_CAPACITY = 200`), external FIFO `ContainerParcel` queues (`addContainer`, `dequeueParcel`, `exportParcels`), `restoreSavedState` ID-filtered save hydration, `addOrSpill` overflow handling, UID-safe mutations (`removeByUid`, `replaceByUid`), and `O(1)` version-cached `snapshot()` for HUD/bow queries.
- `game/experiment/save.ts` — schema-versioned (`v1`) local Auto-Save (`botrun.activeRun.v1`) & `2`-slot persistent Cross-Bot Heirloom Stash (`botrun.heirloomStash.v1`, `#stash-pop` UI): serializes/hydrates gear + `+1..+3` enchants + craftsmanship grades, Bag + `Mark Sell` + FIFO parcels, stats/buffs/cooldowns, and rebase-invariant `heroRow`/`chunkSpecs`, wiping the active run immediately on `0 Grace` permadeath while preserving Heirlooms.
- `game/experiment/data/{loot,items,creatures,progression,strings}.ts` *(re-exported via `equipment.ts`)* — pure zero-Babylon MMO registries:
  - `loot.ts`: `CHESTS`, `LOOT` (incl. `loot-iron-ore`, `loot-gold-ore`), arrows, cooked food tiers, consumables (`Gold Shots`, `Lard`, `Improvised Lantern`).
  - `items.ts`: `ITEMS`, `72` worn armor pieces (`24` Cloth + `24` Leather + `24` Metal), `7` melee weapon lines (`0★–3★`), bows, no-star tools (`weapon-hatchet`, `weapon-pickaxe`), combine chains, Trader shop.
  - `creatures.ts`: `CREATURES` (base + standalone `skeleton` + 18 V3 variants), `ENCOUNTER_SLOTS`, `BIOME_SPAWN_POOLS`.
  - `progression.ts`: `EPB` encounter curve, `Cloth → Leather → Metal` Virtual Shopper, `1★–3★` Beast Mutations & Golden Lucky Mobs.
  - `strings.ts`: `STRINGS` & `GOBLIN_QUIPS`.

### Rendering, Combat, Spawning & Camp Systems
- `game/experiment/actor-sheet.ts` — `ActorSheet` offscreen `2592×768` armor+body compositor (`27×8` of `96×96` cells, per-layer enchant alpha-tag encoding `252/248/244`, Bandit skin-tone remap, exported 8-dir hand/offhand/bow sockets + Camp paperdoll `drawSouthIdle` weapon overlay) + `180ms`-staggered adaptive `ActorSheetPool ≤ 6`.
- `game/experiment/weapon-cards.ts` — 1-atlas (`512×512`) volumetric 3D Weapon Card renderer (`1` visible + `1` `SHADOW_ONLY` draw call for all armed humans):
  - Packs `1H` melee (`32×32` + Guardrail #1 fallback), `64×64` `2H` Tridents, `9`-frame empty-string Bows + nocked arrows with 3-slice normal-extruded blade/haft thickness, `WeaponEnchantPlugin` (`+1/+2/+3` + Golden), 3D melee arcs, `1`-draw-call slash ribbons, `enchant-trails.ts` wakes, and `rebaseZ`.
- `game/experiment/back-cards.ts` — 1-atlas (`512×512`) simultaneous volumetric 3D `Back` & Multi-Plane `Wings` renderer (`1` visible + `1` `SHADOW_ONLY` draw call):
  - Zero-GC collar-pinned volumetric `6×2` Verlet Capes (`CAPE_COLLAR_SOCKET` running-lean tracking, `frac²` upper-spine hug, side-slim / diagonal-full 3-slice alpha-silhouette thickness, atlas dark-outline softening, `3★` ground-drag, 45° depth guard), 4-slice Quivers/Packs, 2-slice + top-ridge `5`-plane flapping Wings (`playWingFlap` SFX, `2★–3★` levitation + 2-color glow), subarray VBO uploads, `BackEnchantPlugin`, `WorldFog3DPlugin`, and `rebaseZ`.
- `game/experiment/enchant-trails.ts` — zero-GC `1`-draw-call additive world-space particle trail batch (`EnchantParticleTrailBatch`, hard-capped at `220` live motes / `110` during active chunk streaming or open UI overlays, per-actor `1 / sqrt(emitters)` density normalization + `0.42×` armor trail scaling when Wings/Cape trail, soft throttle above `62%` cap, `32×32` nearest pixel-art atlas, `SQRT2`-compensated `1:1` ortho quads, `rebaseZ`-safe).
- `quality.ts` owns the independent craftsmanship grade, scoring, and stat multipliers. Bag metadata and equipped quality map preserve grades through transfers, matching, and saves; legacy missing grades are Normal.
- `enchant-pattern.ts` provides the tier-specific shared GLSL pattern function for world gear and hero preview. `enchant-icon.ts` applies matching CSS-scrolled, alpha-masked textures and sprite glow to icons without per-icon WebGL or enchant slot borders. Quality glints and local halos share the existing capped particle batch.
- `game/experiment/projectile.ts` — zero-GC `600`-slot SoA `ProjectileSystem`: procedural `128×64` pixel-art atlas, 1-draw-call camera-parallel `SpriteBatch` (`useVertexColors`, `hasVertexAlpha = false`), `O(1)` 2D spatial cell segment-sweep collision with piercing hit history, homing support, and `spawnStressBulletWave`.
- `game/experiment/{spawner,combat,camp}.ts`:
  - `spawner.ts` — `BUCKET_Z = 512` `EPB` chunk spawner (`SharedMobBatch`, `HumanoidSquadBatch`, `GoldenMobPlugin`, per-piece `EnchantArmorPlugin`, `AbyssalVortexPlugin` on Chaos Gem drops, `ItemDrop.meta` preservation, Overrun Boss Camps, coin ambushes, sieged/recycled Trader, south eviction & `Z`-rebase, `40` sun shadows, `HpBarBatch` + overhead nameplates, `ContainerBatch` + white `LootAuraBatch`).
  - `combat.ts` — `Dodge → Parry (COUNTER QTE) → Block`, CC/DoTs, NPC brawls, bow stop-to-shoot/kiting, and `0.6s`-telegraphed NPC weapon specials.
  - `camp.ts` — dynamic per-food cooking gauge, fire lighting, Lantern lighting/fuel, and camp coordinator.
- `game/experiment/{refining,crafting,woodcutting,mining,prayer,fishing}.ts`:
  - `refining.ts` & `crafting.ts` — `15`-recipe Per-Material Camp Refining (grade-scaled `1×/2×/3×` fish extraction via `anyPool` & unlit-fire Coal) + bite-sized 4-view `#craft-pop` (incl. `craft-rod-0` & quality-graded `craft-dragonfly-lure`).
  - `woodcutting.ts`, `mining.ts`, `prayer.ts` & `fishing.ts` — `#chop-pop`, `#mine-pop` (`236px` narrow panel, `224×244` stage, `256px` `4×` ore rock, enlarged seam/shockwave/spark tap VFX & `22px` strike tags), `#pray-pop`, and Stardew fishing:
    - Fishing plays in-world pixel bobber + golden `"!"` bite, centered `346px` `#fish-reel-box` above `62×62` glowing `#fish-tap-btn`, `2×`-longer/slightly harder fight, vanishing locked chest, common-fish/Floating Debris popups, treasure baits & reactive SFX.

### UI, VFX, Atmosphere, Audio & Tooling
- The gameplay HUD is fixed at its original responsive baseline. `#camp-actions` and `#camp-stash-overflow` must remain siblings outside `#hud-lower`; opening inventory or reparenting Stash cannot alter HUD padding or position.
- `game/experiment/inventory.ts` & `game/experiment/hero-preview.ts` — left-docked `70%` black portrait inventory (Camp paperdoll vs run Bag-only, 4 tabs, virtualized `<= 45`-cell Bag grid & pure-math 30Hz `<canvas>` VFX):
  - `hero-preview.ts` renders a live animated HiDPI WebGL2 Hero Mirror (`224×176` art → `2× dpr` backing buffer at `448×352` CSS px, `pointer-events: none`), **locked to direct `South` front view** with wing-levitation `anchorY` framing compensation, `gl.NEAREST` pixel-crisp hero body, and `gl.LINEAR` + `fwidth` Sharp-Bilinear Texel-AA + 2-program premultiplied soft AA rim for Wings/Capes/Weapons + GLSL `+1..+3` shaders.
  - `smooth-atlas.ts`, `back-cards.ts` & `weapon-cards.ts` pack crisp `1×` `1024×1024` `12px`/`8px`-gutter `BILINEAR` atlases with RGB-only bleed, `fwidth` Sharp-Bilinear Texel-AA + zero-`discard` AA rims, watertight `4×2` vertex-shared sleek wings, `3★` theme-matched self-lit wing glow + `BackWingGlowBatch` 8-tap outer bloom + themed motes, and `2★–3★` wing water flight.
  - Supports UID-bound drag, hold-to-inspect cards, equipped-only `5×2` Chaos Gem Enchant Modal (`+1..+3`, zero horizontal scrollbar, no `backdrop-filter`), static front-facing chests (`frames[0]`), Sell Area, `Mark Sell` (enchant-protected), and pull-up `3×2` Shop drawer.
- `game/experiment/{hud,vfx}.ts`:
  - `hud.ts` — `#top-left` `Distance · Biome`, `#crossroads-ui` signpost (`xr-skull.png`), `#location-reveal` Dark Souls banner, `#dev-seed`, Dev-only `#dev-biome` switcher, buff/debuff chips, `#parry-qte-btn`, vertical right-docked SP picker, `#stats-sheet`, borderless toasts, `syncSmartUI`, Dev Horde Stress Test & `FPS · M · P`.
  - `vfx.ts` — `192×64` `≤ 24` merged 3D damage texts + static word cache, pooled `0.6s` red telegraphs, crowd- & chunk-stream-capped pooled particles (`<= 10` fodder / `5` while streaming; priority `< 14`), flashes, swooshes, distinct 3D shrine blessing VFX, staggered volumetric 3D multi-beam level-up pillars (+ `4.5s` / `2+` fast-level 2D quad fallback) & `rebaseZ`.
- `game/experiment/fire.ts` — continuous `14m` (`8m Day / 1m Dusk / 4m Night / 1m Dawn`) sun/sky cycle (half-opacity Dusk/Dawn shadows + weather overcast/lightning modulation), 1 always-enabled shared campfire `PointLight` (`128×128` cube shadows at dusk/night/dawn, `refreshRate = 4`), Improvised Lantern glow, dry-night fireflies, and unlit emission-masked fire shading:
  - Pools campfire `ParticleSystem` slots across chunk boundaries (zero runtime VBO dispose/alloc), and keeps `activeFires` strictly to burning campfires so `uWFogFire` always carves campfires.
- `game/experiment/weather.ts` — `WorldFog3DPlugin` (Babylon 9 `MaterialPluginBase` for height-stratified, drifting, campfire/Lantern/VFX-carved 3D fog + daytime mist), 10 depth-tested 3D mist banks, 5-state weather (`Clear`..`Storm` + `Auto`), `RainBatch`, `RainSplashBatch`, and storm lightning/thunder:
  - Smooth **Biome Weather Modes:** `Desert` (windblown golden sand/dust & heat haze), `Snow` (continuous 3D snowflakes & cold mist), and `Undead` (low green/violet crypt fog carved by campfires & `2×` Lantern).
- `game/experiment/audio.ts` — Web Audio engine: round-robin `SfxPool` (swings/hits, bows, unarmed, 5 beast families, `9` Skeleton bone cues, 3-variant SFW `human_death`, `wood_chop`/`tree_fall`, `mine_pick`/`vein_shatter`, `14` `fish-*` cues, `shrine_*` + `prayer_sign`, footsteps, chests, `eat_bite`, `reveal_*`), `≤ 3 voices / 45ms` limiter (`5ms` duck), `-36%` combat mix, fire crackle, Goblin quips, ambience, thunder, travel & branch music, `15%` pause duck & teardown.
- `game/experiment/editor.ts` & `game/vite.config.mjs` — dev-only desktop `?editor` (legacy `640×3648`) & `?editor=haven` (`1280×2048` Starter Haven Builder with live `Dirt 5` ellipse sculpting, prop layers & mobile safe-frame guides; excluded from prod builds), local-only `/__editor/{files,save,haven}` endpoints with SHA-256 conflict guard & backups, and branch-gated `__BOTRUN_DEV_SANDBOX__` (`false` on `main` → `Play` mode & no `Test Dummy`).
- `game/experiment/dev-persp.ts` & `dev-backdrop.ts` — `[Experiment]` 3D camera modes (`Classic` / `3D Cam 1` / `3D Cam 2`), player tuner, HUD variants & perspective rendering. All 3D camera invariants live in [docs/CAMERA_3D.md](docs/CAMERA_3D.md).
- `game/experiment/{placements,footprints,library,shadows}.json` & `game/woodland.json` — map placements, sprite metadata, and shadow caster overrides.
- `game/public/`:
  - `equipment/` (`72` packed `2592×768` sheets: `24` Cloth + `24` Leather + `24` Metal aligned to `game/human-combat.png`, packed via `tools/pack-equipment.ps1`) + `equipment/icons/` (`32×32` icons).
  - `mobs/` (packed 8-row sheets for base mobs, standalone `skeleton.png` `20×8`, and 18 V3 variants, packed via `tools/pack-mobs.ps1`).
  - `craft/` (`workbench.png`, `arrow-long-0..3.png`), `hud/`, `audio/`, `loading/`, and `meadow/woodland/` (finalized PixelLab objects).
- `tools/` — `build-asset-library.mjs` + `asset-library.html` (`postbuild` → `dist/library/index.html`), `pack-equipment.ps1`, `pack-mobs.ps1`, PixelLab sync/verify scripts, and `pixellab-mcp-bridge.mjs` (token in gitignored `.botrun-editor/pixellab.dpapi`).
  - **ChatGPT PixelLab connection:** Launch `Connect PixelLab for ChatGPT.cmd` from the owner's Windows desktop and keep its connector window open. The owner's DPAPI token remains in that account; `pixellab-local-connector.mjs` forwards authenticated JSON-RPC only to PixelLab's MCP endpoint over a private loopback port.
  - `pixellab-mcp-bridge.mjs` uses an explicitly supplied `PIXELLAB_API_KEY`, then the local connector, then the original DPAPI credential (when running as the owner). The connector's gitignored `pixellab-connector.json` contains only its ephemeral loopback session key, never the PixelLab API token.
  - Before generating assets, use the bridge via Node if the native PixelLab MCP tool is unavailable. Verify `tools/list`, `get_balance`, and `get_pro_flash_capabilities` (read-only). The connector was verified live against these tools plus `list_characters` and `list_objects` on 2026-12-20.
  - If the connector window closes, relaunch it; if the API token expires, renew it in the owner's account. Do not retry an uncertain generation submission blindly: check `list_jobs` first to avoid duplicate charges.

---

## Do-Not-Break Rendering & Safety Invariants

- **Coordinates, `2×`-wide 3-chunk ring & 45° ortho projection:**
  - Gameplay streams 3 reusable `1280×2048` chunks (`PLAY_ROAD_CENTER_X = 640`, road radius unchanged `~28–34px`, `PLAY_ORIGIN_ROW = 3648` heading north; `?editor` loads 1 `640×3648` chunk).
  - `slope = Math.SQRT1_2`; `depth(row) = (zOriginRow - row) / slope` and `rowFromZ(z) = zOriginRow - z * slope` (rebased by multiples of `BUCKET_Z = 512` at `hero.z >= 20,000`); upright cards scale `y` by `1 / slope` to render `1:1`.
- **Integer-scale pixel-stable camera & Dev creature scaler:**
  - `stepResolution` steps integer physical-px-per-art-px `scale` from `~480`-height baseline down to `ceil(physW / 640)` (defaults closest to `360×675`); Dev `stepDevZoom` steps `1px` across `ceil(physW / activeChunkWidth)..floor(physH / 96)`.
  - Classic renders at one pixel per art pixel with CSS sub-pixel pan. Independent creature scale normally promotes it to native rendering. Actor and weapon cards snap to `1 / pixelsPerUnit` as needed.
  - [3D resolution](docs/CAMERA_3D.md#player-camera-modes) uses a viewport-sized canvas without pan borders. Keep ortho extents in art units. Apply the render fraction to the drawing buffer, `pixelsPerUnit` and Babylon hardware scaling for picking. Cap each dimension at 4096 or the lower GPU limit.
  - `followCamera` snaps ortho edges to framebuffer pixels; `trackSun` snaps shadow texels in light space.
- **Matte materials & upward normals:**
  - Ground, scenery, faded trees, actors, and fire cards use matte `StandardMaterial` (`specularColor = Black`, never `PBRMaterial`); campfires (`roaring`/`embers`/`cold`) stay out of `SceneryAtlas` and burning `fireMaterials` omit `WorldFog3DPlugin` so lit flames never dim in fog.
  - Upright cards set upward `(0, 1, 0)` normals for uniform lighting across Day/Dusk/Night/Dawn and around campfires (diagonal fallen logs tilt `flat = 0.90` and tents `flat = 0.24` into depth with matching normals). Actors and fire cards set `disableLighting = true`.
- **Ground-only crisp shadows:**
  - **Only flat ground chunks receive shadows** (`receiveShadows = false` on upright cards, trees, props, and actors — eliminates self-shadowing/flicker).
  - Sun casts `2048×2048` 1-tap silhouettes (`shadowFrustumSize >= 1024`, `shadowMinZ = 200`, `shadowMaxZ = 2200`, `bias = 0.0002`, `normalBias = 0`, zero PCF) with `±280/320px` scenery & `±260px` actor margins, capping crisp actor shadows at the nearest `40` (+ `ContactShadowBatch` overflow):
    - *Direct visible-card casters:* Humans, trees (`SHADOW_ONLY` twin when `24%` occlusion-faded), diagonal fallen logs, chests, fire-pit rims.
    - *Offset/shortened `SHADOW_ONLY` card casters:* Stones (`20%` depth back, `85%` height), bushes & saplings (`15%`), straight logs (`12%`), twigs/branches (`2 rows`).
    - *Base-line contour `SHADOW_ONLY` ribbon casters:* Rebuilt per pixel column from base frame (tent wind sway never moves shadows) — firewood (`12%` back, `90%` height), tents (`5%`), fences (`0`), barricades (`2 rows`), with per-sprite overrides in `shadows.json`.
    - *Non-casters:* Grass, flowers, cold pits, flames, smoke.
- **Shared campfire light, fixed resident particle pools & static VFX materials:**
  - Keep 1 always-enabled shared campfire `PointLight` (`128×128` 6-face cube shadows, `refreshRate = 4`) tracking the nearest lit fire to avoid shader recompilation hitches.
  - Combat `ParticleSystem`s use fixed pre-allocated `24+24` `burstPool`/`splatterPool` slots (`disposeOnStop = false`, zero runtime VBO alloc/dispose); shared ring, drop, and level-up pillar materials stay resident (`mesh.visibility` only).
- **Live map & asset safety:** Never touch live `game/experiment/placements.json` in automated tests (use `?editor&testSave` → `.botrun-editor/editor-test/`). Use only finalized native-scale PixelLab Objects (`game/public/meadow/woodland/`).

---

## Dev Preview, Deploy & Multi-AI Handoff Checklist

- Bind UI targets after Inventory and Camp mount. Rebind replaced equipment slots by name, never by pooled bag index. Window offsets apply before child transforms. A sixth value of `1` marks a deleted control as hidden and inert. Window targets only accept translation pairs. `bagGap: [px]` drives grid layout, scrolling and VFX together.

- LAN HUD pairing uses a path-scoped HttpOnly SameSite=Strict cookie. Only token hashes are kept as filenames in ignored `.botrun-editor/hud-devices/`. Removing those files revokes existing browser pairings. Never persist the terminal PIN.

- `phone-controls.ts` owns orientation, movement preference and pointer capture. `phone-layout.css` anchors the existing HUD controls for wide view. Movement consumes the stick in the simulation tick. Enemy picking uses the active camera and viewport CSS pixels.
- HUD editing uses a dev-only dynamic import (`hud-editor.ts`). `data/hud-layout.json` maps IDs from `data/hud-targets.json` to viewport-relative offsets from CSS anchors. Read both legacy `[x,y]` and `[x,y,scaleX,scaleY,degrees]`. Empty offsets restore the original. Never bake edits into the baseline (pre-editor Git revision `274d95d`).
- Keep editor zoom and pan transient in `hud-viewport.ts`. Apply centered scale (0.25–4) and rotation independently of existing CSS animations. Fit transformed bounds within the game viewport and keep Menu accessible.
- `hud-selection.ts` handles selection geometry and `hud-tools.ts` supplies arrangement and drawing tools. Optional `groups`, `locked` and `shapes` metadata travels with the poses. Decorations ignore gameplay pointer events.
- `hud-comments.ts` stores optional `comments` in the same layout transaction. Each records screen, target IDs, normalized viewport point, text and resolution state. Reserve IDs of referenced shapes after deletion. The Vite `publicHud` build plugin strips comments from production.
- `game/hud-save.mjs` validates poses and metadata at `/__hud/save`, checks the prior layout, pairs LAN clients with a server code and backs up each replaced layout under `.botrun-editor/hud-backups/`. Suppress layout hot reload during a run. Map editor routes remain PC-only.

- **Phone / PC preview:** `Preview on PC.cmd` serves loopback port `5173`. `Preview on phone.cmd` serves LAN port `4173` with its own Vite cache and skips Vite's process lock. Both previews can run together. Strict port binding prevents a second listener on the same address.
- **GitHub Pages:** Pushing `main` triggers `.github/workflows/deploy-pages.yml` (`GITHUB_REF_NAME=main`, setting `__BOTRUN_DEV_SANDBOX__ = false` so `Dev` mode, `Test Dummy`, and boot Dev Altar stay off; `vite build --base ./` + `postbuild` `tools/build-asset-library.mjs`), publishing `/` (game, editor excluded) and `/library/` (asset catalog + live style guide from `docs/ART_AND_PIXELLAB.md`).
- **Owner-operated publish helper:** `Publish Botrun to main.cmd` uses the owner's existing Windows Git login. It previews changes for confirmation, fetches and checks branch ancestry, builds, commits and pushes `botrun-2.5d`, merges into `main`, builds and pushes `main`, then returns to the working branch. It stops on errors and never force-pushes.
- **Before finishing a slice:**
  1. Run `npm run build` (`tsc && vite build` + asset library postbuild) to verify a clean build.
  2. Update `Current Work` in [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md) and rotate completed slices into [docs/BUILD_LOG.md](docs/BUILD_LOG.md).
  3. Confirm touched docs stay comfortably within the chunk budget (split into a focused `docs/*.md` if a section grows heavy rather than cramming lines).
  4. Commit clean milestones on the active branch before switching AI models/providers.
