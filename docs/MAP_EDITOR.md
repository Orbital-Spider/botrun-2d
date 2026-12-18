# Botrun 2D — Map & Shadow Editor (`?editor`)

Read this file only when working on `game/experiment/editor.ts`, `game/vite.config.mjs` editor endpoints, `placements.json`, or `shadows.json`. Keep under 32 KB / 500 lines.

## Scope & access

- **URLs:** Open the running desktop Vite server with `?editor=haven` (**Starter Haven Builder**, `1280×2048` play-chunk space; also 1-click via `Settings → Haven Builder` on PC dev server) or `?editor` (legacy `640×3648` southern meadow map) at `http://127.0.0.1:5173/` (`npm run dev`) or `http://127.0.0.1:4173/` (`npm run phone`).
- **Build exclusion:** `game/experiment/editor.ts` is lazy-loaded in dev only and excluded from production/GitHub Pages builds.
- **Live 3D fidelity:** Both modes run inside the live Babylon scene so lighting, shadows, campfires, rectangular prop hitboxes, and night look final.

## Starter Haven Builder Mode (`?editor=haven`)

- **Target file (`game/experiment/data/starter-haven.json`):** Hand-builds the Runner's Hub loaded 1:1 by `stampStarterHaven` in `prefabs.ts` (aligned to a straight north-south starter road segment `rows 3648..3156` in `director.ts`), never modifying `placements.json`.
- **Live Dirt Plaza Sculpting (`Dirt 5` tool, key `5`):** Click to add, drag to move, or pull the 4 ellipse handles (`Rx`/`Ry`) and toggle `No road turnout bridge` to sculpt `DirtPatchMask` dirt patches directly on the `1280×2048` 3D ground with real-time band repainting and unified `Ctrl+Z`/`Ctrl+Y` undo/redo.
- **Prop Layers & Road Mode Preview:** Assign any prop to `Always (All Bots)`, `New Bot Only (Dead-End)`, or `Continue Only`, and toggle `Road: New Bot (Dead-End)` ↔ `Road: Continue (Open South)` to preview both Lobby states live.
- **Mobile Framing Guides (`Guides G`, on by default):** Displays the `360×675` portrait phone Main Menu safe frame (including `LOGO AREA` & `START RUN BUTTON AREA` bands), `BOT SPAWN` crosshair (`(640, 3380)`), `▲ WALK-NORTH RUN START` line (`row 3294`), and camp safe-zone rings.
- **Local save (`/__editor/haven`):** Saves `starter-haven.json` with automatic timestamped backups in `.botrun-editor/haven-backups/`; `?editor=haven&testSave` writes only to `.botrun-editor/editor-test/starter-haven.json`.

## Palette & editing tools

- **Palette:** Lists every placeable finalized PixelLab object grouped by category and family with thumbnails.
- **Select:** Click to pick, click again to cycle objects behind, `Shift`-click to multi-select, box-drag, drag to move, arrow keys to nudge.
- **Place & Variant:** Single-object placement, variant cycling, `Rotate` (8-dir fences and barricades), `Duplicate`, and `Delete`.
- **Paint brush:** Configurable radius, density and spacing; mixes selected sprites, avoids identical neighbors, and supports a keep-off-road toggle.
- **Erase:** Filtered by current palette selection, category, or everything.
- **Scale:** Dragging selection knobs scales anchored at the opposite side (`Alt` anchors at center). Corner knobs preserve aspect ratio unless `Shift` is held; side knobs stretch 1-axis. Multi-selection scales inter-object spacing too. **Snap scale** (`0.25` steps, on by default) keeps pixels clean; panel includes numeric scale input and `Reset scale`.
- **Viewport & history:** Undo/redo, Day/Night toggle, grid and road overlay, pan and zoom.

## Placement format, campfires & shadow tuning

- **Placement tuple (`game/experiment/placements.json`):** `[id, x, row]` plus optional `scaleX, scaleY` (omitted = `1`). Sprites scale around their foot so they stay grounded with matching shadows.
- **Live campfires:** Follow moves, scaling and undo live in the editor. Sparks, flame and smoke anchor to the emission-mask flame center offset by position and scale; light range, intensity and particle sizes scale proportionally.
- **Shadow caster tuning (`game/experiment/shadows.json`):** Tunes per-sprite **shadow depth** (rows set back into footprint) and **shadow height** factor with live preview across every instance of that sprite (see [ARCHITECTURE.md](../ARCHITECTURE.md) for default caster percentages).

## Save flow, conflict guard & live-map safety

- **Local save (`/__editor/save` in `game/vite.config.mjs`):** Accepts local requests only, backs up the previous file to `.botrun-editor/placement-backups/`, writes `game/experiment/placements.json`, and reloads PC and phone previews.
- **SHA-256 conflict guard:** Compares the on-disk parsed placement list hash against the editor's loaded hash and prompts before overwriting external changes.
- **Automated test safety (DO NOT BREAK):** Automated or agent tests must use `?editor&testSave` (writes to `.botrun-editor/editor-test/placements.json`) and must **never** write, restore or clean up live `game/experiment/placements.json`.

## Plugging Hand-Painted `?editor` Areas & Full Chunks into Procedural Runs

- **Registry (`game/experiment/data/authored-stamps.ts`):** Accepts raw `[id, x, row, scaleX?, scaleY?]` tuples painted in `?editor` (`640px` space) or `1280px` play space:
  - **Roadside / Location Area Stamps (`AUTHORED_AREA_STAMPS`):** Paste a cluster of tuples (or slice a bounding box via `extractEditorRegionAsStamp`) with `(anchorX, anchorRow, clearingRx, clearingRy)`. `director.ts` places them beside the live spline road in matching `biomes`, mirrors X when allowed, and registers footprints so procedural grass/trees never overlap hand-painted props.
  - **Entire Hand-Painted Chunks (`AUTHORED_FULL_CHUNKS`):** Paste a `2048`-row window (`sourceWidth: 640` auto-centers `+320px` onto `1280px` gameplay chunks) with `(sourceSouthRow, entryX, exitX, roadWaypoints?)`. `director.ts` schedules matching full chunks without repeats per Bot run and `C1`-splines incoming/outgoing roads smoothly through `(entryX, exitX)`.
