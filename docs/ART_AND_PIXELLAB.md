# Botrun 2D — Art, Scenery & PixelLab Guide

Read this file before generating or importing PixelLab assets, packing sprite sheets, editing icons/UI art, or changing scenery/camp dressing — and read [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md) before writing any PixelLab prompt (including physical material wording for magical/Magitech items). Keep every line under 500 chars and the file under 32 KB / 500 lines.

> **Build coupling:** `tools/build-asset-library.mjs` parses `## Look and feel` (`Target`, `References`, `Humans` bullets) and `### PixelLab` (up to `**Confirmed equipment`) to build the `/library/` Style tab. Keep those markers intact.

## Look and feel

- **Target:** semi-realistic HD pixel art, top-down front three-quarter view. Stone, wood, cloth, leather and metal have believable weight and lighting while staying readable at portrait scale. Lighting, shadows and subtle fog help spot the Bot, enemies and points of interest.
- **References** (project folder `Visual references/`): the HD Pixel Art environment sets pixel density, grounded proportions, sparse ground texture and directional cast shadows. The character GIF is the detail benchmark for limbs, gear and pose in motion. The faceless lineup sets blank heads, blocky silhouettes and readable clothing materials.
- **Humans** have blank, featureless heads and convey identity through silhouette, posture, animation and equipment. The player and all human NPCs share one body, rig and equipment pool, with frames aligned across body and every equipped piece. Eight movement directions are the target (four remain a fallback if modular equipment outgrows budget).
- **First content & star progression:** cloth, leather and iron armor; improvised clubs, bows and shanks. Stars progress visibly on both inventory icon and worn sprite: `0★` rough/partial cover → `1★` full cover → `2★` thick full cover → `3★` thick padded/fitted full cover (e.g., a `3★` wooden weapon may gain metal fittings while staying wooden). Compare `0★` and `3★` gloves and clubs first.
- **Effects:** particles for enchants (part of core art direction) and environmental details (campfire smoke/sparks, dry-night fireflies, gold glints). Sprite normal maps are on hold. Shadow techniques must fit the mobile frame budget.

### PixelLab

Use PixelLab's API or MCP for all PixelLab work. Every graphical asset prompt starts with the subject, then its main color described as **warm** with the desired hue (grass: **a dark-ish warm green**), then:

> Semi-realism. Summer time *(environment assets only)*. Slightly desaturated colors. Warm lighting.

Add the requested dimensions, view, pose or animation. Very big trees use a `256×256` canvas and: *warm green tree. semi-realism. summer time. slightly desaturated colors. warm lighting. no ground under tree.*

Confirmed production human base body (`64×64` figure on `96×96` canvas, PixelLab character `e4c8a309-ec5d-464e-a370-4436361e1f7d`): *Skin-colored male humanoid mannequin wearing beige linen shorts, blank smooth head (faceless), natural adult body proportions, barefoot, relaxed standing pose, arms at sides. low detail. lineless. flat shaded.*

**Generation settings** (read from PixelLab's API, 2026-12-07). Objects store no outline, shading or detail setting, so style comes from prompt words. Characters keep PixelLab defaults except the base body.

- **Environment objects:** create object, `1 direction`, `top-down`, transparent. Canvases: coins `16`, logs/twigs/branches/bushes `32`, grass `48`, rocks `64`, trees `168` or `256`. Size is often written into the prompt (`64x64px warm grey rocks. …`). Fallen logs also add `"no outline, low detail"`.
- **Directional props** (fences, barricade, chests): `8-direction` object, `low top-down` (fence `136×136`).
- **Ambient loops:** `5 frames`. Prompt: *Only the outer leaf or blade tips stir slightly in a soft breeze. Roots fixed. Locked camera. Preserve shape, colors and size.*
- **Creatures & NPCs:** create character, `low top-down`, `48–80px`; `8 directions` for humans, big animals and the Goblin Trader, `4 directions` for small mobs (e.g., Chicken `7c6d417e-d968-4806-baae-546e5cc8664d`, `48×48` canvas, 6-frame walk). Add `"low top-down view"` and `"no face"` where needed.
- **Human base body & worn layers:** `64px` figure on a `96×96` cell, `8 directions`, `low top-down`, `lineless`, `low detail`, `flat shaded`. Equipment layers share its `96×96` cells.
- **Icons:** `32×32`, `1 direction` (rendered at native `32×32` in UI slots, zero fractional scaling). Craftable items also need one long horizontal workbench sprite (`game/public/craft/`).

**Confirmed equipment & animation budget rules:**

- **Worn armor vs weapons:** Armor and capes (`head`, `shoulders`, `top`, `hands`, `back`, `bottoms`, `shoes`) use PixelLab `character_equipment` layers; **wings** are a separate simple animated back sprite. **Weapons never use `character_equipment`** — standalone weapon sprites stamp via per-frame hand sockets `(x, y, angle, depth)` into `ActorSheet.compose()` (supporting dual-wielding and left-hand bows).
- **MVP human animation cap (5–6 max):** Freeze dressed human clips at `Running`, `Falling Back Death`, `Cross Punch`, `High Kick`, plus `1H Weapon Swing` and `Bow Shoot` (reserved 6th clip) as later art slices. Shelved clips (`Walking`, `Fight Stance Idle`, `Lead Jab`, etc.) are neither dressed nor shown.
- **Unarmed vs armed clips:** `High Kick` (and future unarmed attacks) plays **only** when holding no weapons; armed humans use `Cross Punch` (`attack1`) until dedicated weapon swing / `Bow Shoot` clips land.
- **Skeletons `[Deferred]`:** Post-MVP because skeletons will also use modular armor dressing.
- **Cost-saving options `[Open]`:** Derive star tiers via code/PixelLab `recolour` + trim/enchant effects (already used for `0★/1★/3★` arrow icons and long workbench arrows recolored from `2★` iron art); keep 4-dir fallback only if 8-dir dressing outgrows budget.
- **Library rule:** Only finalized objects saved in the PixelLab Objects library (at native pixel scale) plus hand-made UI are used in game — never unfinished candidates awaiting review.

## Asset tool alternatives

- **[Proposal] Independent asset tools:** Evaluate Retro Diffusion for scenery and Spritesheet AI for eight-direction creatures with fixed appearances. Compare output at the game's native scale before importing it.
- **[Proposal] Modular gear acceptance test:** Require a transparent glove layer that stays aligned to the existing `96x96` human rig across all eight directions of `Running` and can be equipped on its own. PixelDoll is a candidate for evaluating a different interface to PixelLab's equipment workflow.

## Scenery, camps & ambient motion

- **Terrain & road:** Flat 3-chunk `640×10,944` road (`3 × 640×3648`, rows `3648` south meadow to `-7296` north forest) painted with the sole `64×64` Wildflower Meadow tileset. Ditch, banks and hills were removed because slopes clipped sprites. Southern grassland transitions northward into mid woodland and dense northern forest with progressive canopy shade.
- **Foliage & stone clustering:** Grass and flowers grow in single-family/color patches with mixed individual sprites so identical tufts rarely touch and no tuft is heavily overlapped by more than two others. Shorter grass and smaller stones line the road; tall grass and big stones sit further out (with occasional road-edge exceptions).
- **Trees & player occlusion:** Trees grow in single-type groves and smoothly fade to `24%` opacity whenever trunk or canopy covers the player (retaining full-strength real-time ground shadows and restoring to opaque batched instances once clear).
- **Props & road clearance:** Rocks cluster; bushes form thickets; fallen logs lie beside the trail. Large 8-dir fences line verges and camps (end-on East/West views excluded because they read as tall posts); the smaller early fence runs in short, widely separated stretches. Only barricades may reach onto the road. Grass is cleared around fire pits, firewood, and barricades so camps stay walkable. Stable per-placement depth tiebreaks prevent same-row z-fighting.
- **Roadside camps (5 per stretch):** 3 camps in chunk 1 (southern meadow) using both tent variants and all 3 fire states (cooking fire with flame/sparks/smoke, embers with weaker glow, cold abandoned pit casting no shadow), plus 2 northern forest camps (`row -1840`, `row -5420`) generated in chunks 2–3.
- **Ambient loop cadence:** Native 5-frame PixelLab loops. Fires cycle continuously. Ping-pong forward/back with independent random pauses: grass `7–20s`, flowers `10–24s`, trees/bushes/saplings `12–30s`, tent cloth `60–150s`. Static props (rocks, fences, fallen logs, twigs, branches, gold piles, firewood, barricades, cold pit) never animate. Dropped/bag chests spin through their 8 direction frames; dropped gold piles glisten via warm-white engine glint particles.
