# Botrun 2.5D — Architecture & Invariants

## Layout
- `game/experiment/main.ts` — entry (`?editor` lazy-loads `editor.ts` in dev only), `Play` endless auto-run & `Dev` modes, wildlife + rare road bandits across 3 map chunks, AoE combat, dual-wield `W1`/`W2` weapon specials, Gold Shots, Golden Potion, Rescue Strike, Grace revival, campfire rest & cooking mini-game, pooled 3D combat VFX, Diablo 2 Fog of War overlay, startup loading screen + shader pre-warm, HUD, and render loop.
- `game/experiment/equipment.ts` — 10-slot equipment, full 24-piece Cloth armor (`0★–3★`), 10 starter weapons, chests, wildlife/cooked/scrap loot catalog, non-equipment stacking helpers (`countBagSlots`, `canAddToBag`, `isStackableItem`), 3-of-a-kind combine (including equipped gear with auto-equip), shop stock & sell pricing, NPC loot/chest rollers, prototype fallback 32×32 icon painter, and `ActorSheet` offscreen 2592×768 compositor (27 cols × 8 rows of 96×96 cells, dual hand-socket weapon stamping, 1 mesh/draw call/shadow caster per human, per-direction Z-order).
- `game/experiment/inventory.ts` — left-docked portrait inventory UI (`5×5 = 25-slot` grid with `×N` stacking for non-equipment, 70% black translucent panels, compact top paperdoll with exact 2×64 live Bot preview & 3-stat PWR/SPD/ENR box, floating COMBINE CTA, PixelLab gold coin icons, hold-to-inspect RPG item info cards, spinning 8-dir tap-to-open chests with sparkle VFX, yellow drag-to-sell Sell Area, and pull-down Shop drawer over the bag grid with `WEAPON`/`ARMOR`/`MISC` tabs + 10G refresh).
- `game/experiment/audio.ts` — Web Audio API sound engine: medieval RPG SFX (staggered post-tap WAV decode), continuous day/night ambience crossfade, proximity campfire crackle, occasional travel music cues, pause ducking, and mobile focus/visibility suspend & teardown.
- `game/experiment/world.ts` — WebGL 2 engine, ortho camera, integer pixel-scale resolution stepper (`stepResolution`), 3-chunk terrain builder (single meadow chunk in `?editor`), sun/shadow map (`cast`/`uncast`/`setSunDirection`), Z-band spatial bucketing for instanced scenery, async contour shadow casters + `waitForWorldReady`, and `editable` hooks.
- `game/experiment/ground.ts` — `640×3648` per-chunk meadow/forest canvas painter (`MAP_CHUNKS = 3`, total `640×10,944`, rows `3648` to `-7296`, progressive forest canopy shade) + `road(y)` / `pathRadius(y)`.
- `game/experiment/fire.ts` — 10-minute continuous `Day/Dusk/Night/Dawn` lighting cycle, 1 always-enabled shared campfire `PointLight` (shadows active at dusk/night/dawn, `refreshRate = 4`), per-fire particles/fireflies, and unlit fire shading.
- `game/experiment/editor.ts` — dev-only map & shadow editor (excluded from prod builds).
- `game/vite.config.mjs` — dev-only local endpoints (`/__editor/files`, `/__editor/save`) with SHA-256 conflict guard & backups.
- `game/experiment/{placements,footprints,library,shadows}.json` & `game/woodland.json` — map, sprite metadata, shadow overrides.
- `game/public/equipment/` — packed 2592×768 transparent equipment layer sheets (all 24 Cloth `0★–3★` pieces aligned with `game/human-combat.png`, 216 frames each incl. `High Kick`, packed via `tools/pack-equipment.ps1`) and `icons/` (49 finalized 32×32 PixelLab icons covering weapons, Cloth armor, wildlife/cooked food, and scraps).
- `game/public/{mobs,hud,audio}/` — 8 packed wildlife mob sheets (`bear`, `boar`, `cow`, `pig`, `shroom`, `slime`, `spider`, `wolf`, packed via `tools/pack-mobs.ps1`), HUD action/buff/VFX icons, and SFX/ambience/travel music audio files.
- `game/meadow.js` / `game/main.js` — retired Phaser 4 alpha (legacy; do not maintain — Babylon.js is the production engine).
- `tools/` — PixelLab sync/verify scripts, `pack-equipment.ps1`, `pack-mobs.ps1`, & local MCP bridge (`pixellab-mcp-bridge.mjs`, token in gitignored `.botrun-editor/pixellab.dpapi`).

## Do-not-break invariants
- **Coordinates:** map is 3 chunks of `640×3648` (`640×10,944` ref px, rows `MAP_MAX_ROW = 3648` south down to `MAP_MIN_ROW = -7296` north; `?editor` loads only the southern `640×3648` meadow chunk); `slope = Math.SQRT1_2`; `depth(row) = (3648 - row) / slope`; upright sprite cards scale `y` by `1 / slope` so they render 1:1 on screen at 45° ortho pitch.
- **Pixel-stable camera:** `followCamera` snaps ortho edges to whole framebuffer pixels; WebGL renders at native `1:1` art px (`pixelsPerUnit = 1`) on both phone and desktop and applies residual sub-art-pixel pan via CSS `translate3d` in physical display pixels whenever `scale > 1`. `trackSun` snaps shadow-map texels in light space.
- **Lighting & shadows:** sprite card normals flip Z to face the sun; actors and fire sprites are `unlit = true`; scenery uses real-time shadow maps (`bias = -0.002`, `normalBias = 0`, 1-tap on mobile / low-quality PCF on desktop) with hidden offset/height twins or base-line contour ribbons (`SHADOW_ONLY` layer); tiny grass/flower cards disable `receiveShadows`; 1 always-enabled shared campfire `PointLight` prevents mid-run shader recompilation hitches.
- **Live map safety:** never modify `game/experiment/placements.json` during automated tests; use `?editor&testSave` (writes to `.botrun-editor/editor-test/`).
- **Assets:** use only finalized PixelLab Objects (`game/public/meadow/woodland/`), native pixel scale.

## Handoff checklist (multi-AI workflow)
- Run `npm run build` (`tsc && vite build`) to confirm a clean build before finishing a slice.
- Update `Current work` in [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md) with what changed and where work stopped.
- Commit clean milestones on the active branch before switching AI providers.
