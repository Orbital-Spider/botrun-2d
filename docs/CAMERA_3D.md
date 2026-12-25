# 3D Camera Modes — Architecture & Invariants

The live perspective camera uses the existing sprites. The separate art experiment is described below.

## Player Camera Modes

- Landscape 3D uses the published `Cam 2` preset and Portrait 3D uses `Cam 1` (initialized from `Cam 2` for Portrait tuning). Lobby Settings and the in-run Menu switch between 3D and Classic, and switching between Portrait and Landscape automatically selects `Cam 1` or `Cam 2` while in 3D mode. The tuner lets you inspect and adjust either camera.
- The device remembers the last camera in `botrun.camMode.v1`. The desktop map editor always uses Classic and leaves this choice alone.
- Both 3D cameras use perspective and the widest integer art view. In portrait they use `hud-layout-3d.json`. Classic restores orthographic rendering, normal prop sizes, the previous Classic resolution and `hud-layout.json`.
- In 3D, tap Render in Settings or MENU to cycle Auto → 100% → 75% → 50% of native viewport width and height (default `50%` from `data/app-defaults.json`). Both cameras share the device setting `botrun.render3d.v1`. The control shows the resulting percentage and drawing buffer dimensions. Dev → Bot variants also offers direct presets.
- Auto uses the integer scale based on viewport width (normally 50% at 1080 px, 33% at 1440 px). Independent creature scaling can raise Auto to native. Render changes leave camera framing, HUD and Bot size unchanged.
- Loading a camera applies defaults, the matching entry from `data/cam-presets.json`, then any device tuning under `botrun.devPersp.mode.<mode>.v1`. Reset clears tuning and restores the published preset. Named saves load explicitly.
- Both Portrait and Landscape Play support road auto-run (`AUTO`) and `CHILL` toggle; Dev uses manual movement. See [UI and HUD](UI_AND_HUD.md) for movement and target selection.
- Both 3D cameras default to a 20-degree look into sustained sideways travel relative to the selected North/Road heading. At full lead the default Bot offset places it near the trailing third of the screen.
- Directional look-ahead filters actual sideways run velocity continuously. A damped turn builds gradually from rest and carries its speed through direction changes. At default speed a full reversal crosses neutral heading in about 0.62 seconds.
- Lateral framing follows through centre continuously as the Bot changes sides. Short alternating taps produce little camera motion. Stationary attack facings do not steer the view.

## Player Camera Tuner

- The translucent tuner is available in Play and Dev. Opening it from Classic enters Cam 2. The header switches between the 3D cameras. Closing keeps the current camera active.
- MENU → 3D Camera Tuner opens on Turn. Turn angle sets total look (0–35°), Orbit share sets how much comes from physically rotating the camera (0–100%), Bot offset sets the trailing distance from centre (0–35% of screen width) and Turn speed changes response (50–200%). Defaults are 20°, 10%, 17% and 100%. Drag to preview live and release to remember the setting for that camera on the device.
- Use 44px touch targets. View controls pitch, FOV, distance and aim height. Motion controls North/Road heading, look ahead and smoothing. World controls backdrop, fog colour and distances, and render distance.
- Presets saves, loads and deletes named device presets (`botrun.devPersp.presets.v1`). Tap A/B to load or hold to store (`botrun.devPersp.ab.v1`).
- Only the local Vite development preview offers Publish. It sends local presets named `Cam 1` and `Cam 2` to `/__hud/save/cam` with HUD pairing. Reload to use the updated project presets.

## HUD Layout Variants

- Portrait uses the classic or 3D layout for the active camera. Landscape uses `hud-layout-landscape.json` with either camera.
- Switching view or camera restores the matching layout, including in-session edits. The HUD editor saves and checks conflicts against the active file. Each variant keeps backups and strips review comments for production.

## Rendering Invariants

- `world.ts` keeps the 45° ortho `camera.position`/`orthoTop` for all gameplay code and only freezes a substitute projection (`inverse(orthoView) · Scaling(1, slope, slope) · perspView · perspLens`), rendering a perspective shot in true art-px proportions behind the hero.
- Picking (`scene.pick`) uses the frozen matrices, so tap-to-steer works in 3D unchanged.
- Camera follow: exponential smoothing, optional road-heading yaw (`road(row)` tangent, clamped `±0.7 rad`), and a fixed world-up vector.
- Orbit share splits the selected turn angle between world-Y rotation and horizontal lens shift. At the defaults, the rig rotates 2 degrees and the lens supplies 18 degrees. Sideways translation compensates at Bot depth. Steering keeps pitch fixed and the horizon level. Legacy turn-tilt settings are ignored.
- `WorldFog3DPlugin` adds an art-px distance haze (`uWFogPersp*`) toward the `clearColor` (black sky + fog by default, or sky blue) that hides the end of the 3-chunk ring.
- `dev-backdrop.ts` draws 3 procedural pixel silhouette bands (mountains, hills, pine line) as background `Layer`s at the true horizon angle, scrolled by camera yaw and x. Babylon's texture matrix is `v' = v · vScale + vOffset`.

## Ranges, Sizes & Projections

- Scenery mounts out to the effective visible distance (capped to `fogEnd + 240` art-px rows when `backdrop` is off, or `Render dist` when `backdrop` is on), with per-prop 3D radial fog-horizon, behind-camera, and non-caster horizontal frustum culling; actors use `actorViewTop()` for draw/sim ranges.
- HP bars and name tags scale by `labelScaleAt()` to keep their ortho on-screen size.
- 3D-only prop scale (`propScale3d`): trees `×1.25`, grass `×0.75`; applied at render time (never mutating `sx/sy`, which drive regrowth), with a re-mount on mode switch.
- **3D Back Gear & Weapons (`back-cards.ts`, `weapon-cards.ts`):** Capes render as a single watertight `6×4` smooth-shaded cloth mesh with one whole-cape depth guard (preserving flowy cloth physics with zero disjointed polygons); in 3D perspective mode capes scale slimmer/shorter (`0.78×` width, `0.80×` drop, collar lowered `+3px`), wings anchor lower on the shoulder blades (`+5.5px` lower, `0.88×` span, flatter upright tilt, single watertight surface), and dual-wielding while facing South mirrors the left hand's cant roll (`-cant` vs right hand's `+cant`).
- Both 3D cameras fade a tree to zero only when its scaled canopy comes within 110 art pixels of the smoothed lens. Restore beyond 122 to avoid flicker. Walking past the trunk or covering the Bot on screen alone never triggers a fade. Keep the shadow.
- The sun shadow map widens (`≤ 2600`) and shifts ahead along the camera heading.
- Gather pops (`projectArtPointToViewport`; trees anchor low on the trunk at `16` art px) and loot tap/swipe pickup (`projectDropClientPos`) use true 3D positions; ortho projection is untouched in `Classic`.

## [Proposal] Cam 2 playtest

- Compare 80° vertical FOV with the published 86° on the same road stretch, keeping distance and turn settings fixed. Check how early a side target comes into view and how easily the Bot's equipment reads during a turn.
- If the Bot becomes hard to track behind trees, draw a faint warm outline only along the hidden parts of the Bot. Keep the tree opaque.
- Compare the black horizon with the existing backdrop and sky fog at dawn, noon and night. Judge road contrast and whether distant enemies remain readable.
- Check frame pacing on a midrange phone through a dense forest in rain. If needed, test a shorter scenery draw distance with matching fog before lowering resolution.

## [Experiment] Separate art direction

- Explore a low, forward-looking 2.5D world with a visible horizon using published Cam 2 as the baseline. Keep the existing game and production art intact during trials.
- Aim for precise, hand-painted shapes, realistic scale and low to medium surface detail. The December references pair a simple, readable runner with tall trees, bands of sunlight, atmospheric depth and distant landmarks framed by the road.
- `[Open]` Compare fine HD pixel art with a painterly finish that can leave the pixel grid. The human sets the style and scale for higher-resolution monsters, trees, stones and medieval props.
- The new base needs a smooth, blank head, natural adult male proportions, linen shorts and a shared wardrobe that can grow to hundreds of pieces. Keep all eight human facings. Check the back and rear diagonals in motion as closely as the front.
- `[Experiment]` The [Dev comparison](UI_AND_HUD.md#upper-right-stack) uses four distinct PixelLab humans at 96, 128, 168 and 256 px. Each has eight static low top-down facings, without movement clips or fitted gear. Only the player's world sprite changes.
- `[Open]` Test the [simple HD base prompts](PIXELLAB_PROMPTING.md#experiment-hd-human-base) first. Check whether a thin black contour holds up in motion against sunny and shaded scenery. Lineless, selective and coloured edges remain options for later comparisons.
- `[Proposal]` Start with low top-down. Check high top-down if the shoulders or feet look too flat. Cam 2 looks ahead of the Bot, so its line of sight to the body is steeper than the camera pitch. Reserve an eye-level test for a lower viewpoint.
- `[Proposal]` Match mobs and scenery to the Bot in the same phone scene. Try a wolf and a boulder at low top-down, then compare a tall tree at low and side views. PixelLab's Pro Flash Object tool exposes both top-down angles even for one facing. The standard one-direction object tool only offers top-down or sidescroller.
- Compare at equal visible height first, then adjust the Bot alone to judge world scale. Keep the existing equipment, inventory mirror, collision size and combat stats intact.
- `[Proposal]` Follow the [candidate review process](PIXELLAB_PROMPTING.md). Once a base is picked, check an independent glove and torso layer through an eight-way run, including hand overlap. Check dressing cost, frame alignment, phone memory and texture sizes before expanding.
- `[Open]` Compare billboard actors with separate weapon cards against one reusable 3D human rig with fitted clothing and shared motions. The latter could be displayed live or rendered to directional sprites.
- `[Proposal]` Try textured 3D trunks, large rocks, cliffs and bridges for close parallax, painted foliage cards and layered mountains. Match the palette, brush scale and lighting across geometry, billboards and distant scenery.
- `[Proposal]` Use the planned Cinema 4D mock-up to explore hilly terrain and tree construction. Export glTF and screenshots as references for procedural placement and compare against a small in-game scene.
