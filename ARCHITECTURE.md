# Botrun 2.5D — Architecture & Invariants

## Layout
- `game/experiment/main.ts` — entry (`?editor` lazy-loads `editor.ts` in dev only), player + 7 respawning road bandits, combat, out-of-combat HP regen, gold/gear/spinning-chest drops, HUD, render loop.
- `game/experiment/equipment.ts` — 10-slot equipment, full 24-piece Cloth armor (`0★–3★`), 10 starter weapons & chest catalog, 3-of-a-kind combine (including equipped gear with auto-equip), shop stock & sell pricing, NPC loot/chest rollers, prototype fallback 32×32 icon painter, and `ActorSheet` offscreen 2592×768 compositor (1 mesh/draw call/shadow caster per human, per-direction Z-order).
- `game/experiment/inventory.ts` — portrait inventory UI (compact top paperdoll, 6×6 = 36-slot grid with proportional 86% crisp pixel fit, 2× COMBINE CTA, PixelLab gold coin icons, tap-empty-space close, spinning 8-dir tap-to-open chests, live Bot preview, drag-down yellow Sell Area, and pull-up Shop drawer with `WEAPON`/`ARMOR`/`MISC` tabs + 10G refresh).
- `game/experiment/world.ts` — WebGL 2 engine, ortho camera, integer pixel-scale resolution stepper (`stepResolution`), sun/shadow map (`cast`/`uncast`), instanced scenery, shadow casters, `editable` hooks.
- `game/experiment/ground.ts` — 640×3648 flat meadow canvas painter + `road(y)` / `pathRadius(y)`.
- `game/experiment/fire.ts` — placement-driven campfire lights, particles, fireflies, night/day lighting & unlit fire shading.
- `game/experiment/editor.ts` — dev-only map & shadow editor (excluded from prod builds).
- `game/vite.config.mjs` — dev-only local endpoints (`/__editor/files`, `/__editor/save`) with SHA-256 conflict guard & backups.
- `game/experiment/{placements,footprints,library,shadows}.json` & `game/woodland.json` — map, sprite metadata, shadow overrides.
- `game/public/equipment/` — packed 2592×768 transparent equipment layer sheets (all 24 Cloth `0★–3★` pieces aligned with `game/human-combat.png`, 216 frames each incl. `High Kick`, packed via `tools/pack-equipment.ps1`) and `icons/` (34 finalized 32×32 PixelLab weapon & Cloth armor icons).
- `game/meadow.js` / `game/main.js` — retired Phaser 4 alpha (legacy; do not maintain — Babylon.js is the production engine).
- `tools/` — PixelLab sync/verify scripts, `pack-equipment.ps1`, & local MCP bridge (`pixellab-mcp-bridge.mjs`, token in gitignored `.botrun-editor/pixellab.dpapi`).

## Do-not-break invariants
- **Coordinates:** map is 640×3648 ref px; `slope = Math.SQRT1_2`; `depth(row) = (3648 - row) / slope`; upright sprite cards scale `y` by `1 / slope` so they render 1:1 on screen at 45° ortho pitch.
- **Pixel-stable camera:** `followCamera` snaps ortho edges to whole framebuffer pixels; desktop fine-pointer renders 1:1 art px and applies residual pan via CSS `translate3d` in physical display pixels. `trackSun` snaps shadow-map texels in light space.
- **Lighting & shadows:** sprite card normals flip Z to face the sun; actors and fire sprites are `unlit = true`; scenery uses real-time shadow maps (`bias = -0.002`, `normalBias = 0`) with hidden offset/height twins or base-line contour ribbons (`SHADOW_ONLY` layer).
- **Live map safety:** never modify `game/experiment/placements.json` during automated tests; use `?editor&testSave` (writes to `.botrun-editor/editor-test/`).
- **Assets:** use only finalized PixelLab Objects (`game/public/meadow/woodland/`), native pixel scale.

## Handoff checklist (multi-AI workflow)
- Run `npm run build` (`tsc && vite build`) to confirm a clean build before finishing a slice.
- Update `Current work` in [BOTRUN_DESIGN.md](BOTRUN_DESIGN.md) with what changed and where work stopped.
- Commit clean milestones on the active branch before switching AI providers.
