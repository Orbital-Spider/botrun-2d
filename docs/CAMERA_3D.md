# 3D Camera Modes — Architecture & Invariants

The live perspective camera uses the existing sprites. The separate art experiment is described below.

## Player Camera Modes

- New players start with the published `Cam 2` preset. Lobby Settings and the in-run Menu switch between 3D and Classic. Returning to 3D selects Cam 2. The tuner also offers Cam 1.
- The device remembers the last camera in `botrun.camMode.v1`. The desktop map editor always uses Classic and leaves this choice alone.
- Both 3D cameras enable perspective, the highest integer resolution and `hud-layout-3d.json`. Classic restores orthographic rendering, normal prop sizes, the previous Classic resolution and `hud-layout.json`.
- Loading a camera applies defaults, the matching entry from `data/cam-presets.json`, then any device tuning under `botrun.devPersp.mode.<mode>.v1`. Reset clears tuning and restores the published preset. Named saves load explicitly.
- Autorun and combat AI use Play mode. Dev mode uses manual movement.

## Player Camera Tuner

- The translucent tuner is available in Play and Dev. Opening it from Classic enters Cam 2. The header switches between the 3D cameras. Closing keeps the current camera active.
- Use 44px touch targets. View controls pitch, FOV, distance and aim height. Motion controls North/Road heading, look ahead, smoothing and tilt. World controls backdrop, fog colour and distances, and render distance.
- Presets saves, loads and deletes named device presets (`botrun.devPersp.presets.v1`). Tap A/B to load or hold to store (`botrun.devPersp.ab.v1`).
- Only the local Vite development preview offers Publish. It sends local presets named `Cam 1` and `Cam 2` to `/__hud/save/cam` with HUD pairing. Reload to use the updated project presets.

## HUD Layout Variants

- `hud-layout.ts` keeps one active variant (`classic` | `3d`) and re-applies the matching saved layout (or the latest in-session edit of that variant) on switch.
- The HUD editor saves to the active variant (`variant` in the `/__hud/save` body); `hud-save.mjs` writes `hud-layout.json` or `hud-layout-3d.json`, keeps per-file conflict checks and backups (`3d-` prefix), and strips review comments from both in builds.
- Edit the 3D HUD while a 3D camera mode is active; edit the classic HUD in `Classic`.

## Rendering Invariants

- `world.ts` keeps the 45° ortho `camera.position`/`orthoTop` for all gameplay code and only freezes a substitute projection (`inverse(orthoView) · Scaling(1, slope, slope) · perspView · perspLens`), rendering a perspective shot in true art-px proportions behind the hero.
- Picking (`scene.pick`) uses the frozen matrices, so tap-to-steer works in 3D unchanged.
- Camera follow: exponential smoothing, optional road-heading yaw (`road(row)` tangent, clamped `±0.7 rad`), small roll into turns. Upright cards are not re-billboarded, so yaw shows their flatness on purpose.
- `WorldFog3DPlugin` adds an art-px distance haze (`uWFogPersp*`) toward the `clearColor` (black sky + fog by default, or sky blue) that hides the end of the 3-chunk ring.
- `dev-backdrop.ts` draws 3 procedural pixel silhouette bands (mountains, hills, pine line) as background `Layer`s at the true horizon angle, scrolled by camera yaw and x. Babylon's texture matrix is `v' = v · vScale + vOffset`.

## Ranges, Sizes & Projections

- Scenery mounts out to `Render dist` art-px rows ahead; actors use `actorViewTop()` (= `Render dist`) for draw/sim ranges.
- HP bars and name tags scale by `labelScaleAt()` to keep their ortho on-screen size.
- 3D-only prop scale (`propScale3d`): trees `×1.25`, grass `×0.75`; applied at render time (never mutating `sx/sy`, which drive regrowth), with a re-mount on mode switch.
- Both 3D cameras fade a tree to zero only when its scaled canopy comes within 110 art pixels of the smoothed lens. Restore beyond 122 to avoid flicker. Walking past the trunk or covering the Bot on screen alone never triggers a fade. Keep the shadow.
- The sun shadow map widens (`≤ 2600`) and shifts ahead along the camera heading.
- Gather pops (`projectArtPointToViewport`; trees anchor low on the trunk at `16` art px) and loot tap/swipe pickup (`projectDropClientPos`) use true 3D positions; ortho projection is untouched in `Classic`.

## [Proposal] Cam 2 playtest

- If the Bot becomes hard to track behind trees, draw a faint warm outline only along the hidden parts of the Bot. Keep the tree opaque.
- Compare the black horizon with the existing backdrop and sky fog at dawn, noon and night. Judge road contrast and whether distant enemies remain readable.
- Check frame pacing on a midrange phone through a dense forest in rain. If needed, test a shorter scenery draw distance with matching fog before lowering resolution.

## [Experiment] Separate art direction

- **Third-person "HD-2D" fork:** Separate fork idea; pre-prototype (owner mocks it up in Cinema 4D first). Does not change the main game.
- Camera & look: low, forward-facing perspective camera with visible horizon; small asset slice at higher render resolution; "drawn realism" (advanced illustration with chunky pixel texture, not photoreal).
- World: hilly terrain mesh (Unity-style heightmap); trees/rocks as billboards or "3D paper dolls" (textured trunk cylinders + quad/billboard clumps), ideally procedurally built in code; parallax horizon backdrops.
- Actors: humans and monsters stay billboards with separate 3D floating weapon sprites. `[Open]` direction count (4 vs 8, or 5 drawn + mirrored).
- Pipeline to test: PixelLab for characters/gear; a general image model (e.g. Nano Banana) for large environment art; unified by shared palette + texel scale.
- Character-first: the PixelLab human test sets the final look; environment art must match it.
- PixelLab ceiling: animated/8-dir characters max `256×256` canvas (presets ≤`128`, larger sizes beta); static images up to `512`.
- `[Proposal]` Hand-built reference scenes exported from Cinema 4D as glTF (plus screenshots) so agents can read construction and write matching procedural generators.
