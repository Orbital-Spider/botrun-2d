# Botrun 2D — Art, Scenery & PixelLab Guide

Read this file before generating or importing PixelLab assets, packing sprite sheets, editing icons/UI art, or changing scenery/camp dressing — and read [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md) before writing any PixelLab prompt (including physical material wording for magical/Magitech items). Keep every line under 500 chars and the file under 32 KB / 500 lines.

> **Build coupling:** `tools/build-asset-library.mjs` parses `## Look and feel` (`Target`, `References`, `Humans` bullets) and `### PixelLab` (up to `**Confirmed equipment`) to build the `/library/` Style tab. Keep those markers intact.

## Look and feel

- **Target:** semi-realistic HD pixel art, top-down front three-quarter view. Stone, wood, cloth, leather and metal have believable weight and lighting while staying readable at portrait scale. Lighting, shadows and subtle fog help spot the Bot, enemies and points of interest.
- **References** (project folder `Visual references/`): the HD Pixel Art environment sets pixel density, grounded proportions, sparse ground texture and directional cast shadows. The character GIF is the detail benchmark for limbs, gear and pose in motion. The faceless lineup sets blank heads, blocky silhouettes and readable clothing materials.
- **Humans** have blank, featureless heads and convey identity through silhouette, posture, animation and equipment. The player and all human NPCs share one body, rig and equipment pool, with frames aligned across all eight directions. See the [separate art experiment](CAMERA_3D.md#experiment-separate-art-direction) for the higher-resolution trials.
- **First content & star progression:** cloth, leather and iron armor; improvised clubs, bows and shanks. Stars progress visibly on both inventory icon and worn sprite: `0★` rough/partial cover → `1★` full cover → `2★` thick full cover → `3★` thick padded/fitted full cover (e.g., a `3★` wooden weapon may gain metal fittings while staying wooden). Compare `0★` and `3★` gloves and clubs first.
- **Effects & `+1..+3` enchants:** Equipment enchants (`+1`, `+2`, `+3`) add escalating **particles, animated shader, and glow** per individual worn armor layer and 3D weapon card (part of core art direction), alongside environmental details (campfire smoke/sparks, dry-night fireflies, gold glints). Sprite normal maps are on hold. Shadow techniques must fit the mobile frame budget.
- **Enchant patterns (confirmed):** +1 uses crimson-magenta Ember Drift with 4x larger, more varied dots; +2 uses Crossed lines; +3 uses Flowing Waves. Scrolling pattern intensity is reduced by 33% across all tiers. Inventory icons use matching animated textures clipped to each sprite alpha and a sprite-only glow (never an enchanted slot border).
- **Craftsmanship VFX:** Normal = baseline frame and no additional effects; Good = dark silver frame and white glints; Excellent = bright silver frame, more visible silver glints and local halo; Masterpiece = bright gold frame, stronger gold glints and local halo. These coexist with stars and enchantment.
- **Craftsmanship frame art:** Original beveled, hammered, riveted metal pixel-art frames (transparent centers), generated as PNGs by `tools/build-quality-ui-art.mjs`. No PixelLab credits required.

### PixelLab

Use PixelLab's API or MCP for all PixelLab work. Every graphical asset prompt starts with the subject, then its main color described as **warm** with the desired hue (grass: **a dark-ish warm green**), then:

> Semi-realism. Summer time *(environment assets only)*. Slightly desaturated colors. Warm lighting.

Add the requested dimensions, view, pose or animation. Very big trees use a `256×256` canvas and: *warm green tree. semi-realism. summer time. slightly desaturated colors. warm lighting. no ground under tree.*

Confirmed production human base body (`64×64` figure on `96×96` canvas, PixelLab character `e4c8a309-ec5d-464e-a370-4436361e1f7d`): *Skin-colored male humanoid mannequin wearing beige linen shorts, blank smooth head (faceless), natural adult body proportions, barefoot, relaxed standing pose, arms at sides. low detail. lineless. flat shaded.*

**Generation settings** (read from PixelLab's API, 2026-12-07). These describe existing production assets. See [PixelLab prompting](PIXELLAB_PROMPTING.md) for object styling and the separate HD human trial.

- **Environment objects:** create object, `1 direction`, `top-down`, transparent. Canvases: coins `16`, logs/twigs/branches/bushes `32`, grass `48`, rocks `64`, trees `168` or `256`. Size is often written into the prompt (`64x64px warm grey rocks. …`). Fallen logs also add `"no outline, low detail"`.
- **Directional props** (fences, barricade, chests): `8-direction` object, `low top-down` (fence `136×136`).
- **Ambient loops:** `5 frames`. Prompt: *Only the outer leaf or blade tips stir slightly in a soft breeze. Roots fixed. Locked camera. Preserve shape, colors and size.*
- **Creatures & NPCs:** create character, `low top-down`, `48–80px`; `8 directions` for humans, big animals and the Goblin Trader, `4 directions` for small mobs (e.g., Chicken `7c6d417e-d968-4806-baae-546e5cc8664d`, `48×48` canvas, 6-frame walk). Add `"low top-down view"` and `"no face"` where needed.
- **Human base body & worn layers:** Requested a `64px` figure, `8 directions`, `low top-down`, `lineless`, `low detail`, `flat shaded`. Equipment and body share `96×96` cells. The actual south idle in `game/human-combat.png` is 60 px tall and has a black contour. Check exported pixels when matching a style.
- **Icons (`32×32`) & `2H` world sprites:** All inventory/HUD icons stay `32×32`, `1 direction` (native `32×32`, zero fractional scaling). Craftable items also need one long horizontal workbench sprite (`game/public/craft/`).
  - **Two-handed (`2H`) weapon world scale:** `2H` weapons keep `32×32` inventory icons but use **larger sprites on Slice 7's 3D Floating Weapon Cards** sized to weapon class: **`48×48`** for compact `2H` (short/recurve/hunting bows, future `2H` warhammers) and **`64×64`** for human-height `2H` (`3★` Longbow, `2H` Tridents/Polearms, future Greatswords).

**Confirmed equipment & animation budget rules:**

- **Worn armor (`character_equipment`):** Armor/capes (`head`, `shoulders`, `top`, `hands`, `back`, `bottoms`, `shoes`) use PixelLab layers. The measured costs on `e4c8a309` were `6` gens for `make_item` and `24` for `dress_animation` per item per eight-way clip. Estimate again for other bases. The hands slot fits gloves. Held weapons stay separate, as do wings.
- **3D Floating Weapon Cards (confirmed weapon-animation direction):** Live 2D hand-socket stamping over `Cross Punch` is an **alpha placeholder** (bows grip at their middle riser `(11, 11)`).
  - In Slice 7, render `W1`/`W2` on two independent **3D weapon quads** verified across all 8 dirs (melee gripped at hilt/haft; bows gripped at middle riser; `1H` = `32×32`, **`2H` = `48×48` or `64×64` by weapon class** while keeping `32×32` inventory icons; bows use **empty-string PixMiniMax draw clips** while the engine draws the equipped arrow tier on the string) with 3D arcs, depth, shadows, trails & `+1..+3` enchants.
- **MVP human animation cap (`3` dressed clips):** Freeze dressed human armor clips at **`Running`**, **`Cross Punch`**, and **`Falling Back Death`** (`3 × 24 = 72` gens per armor piece, preserving the `27×8` `2592×768` sheet layout; `1H Weapon Swing` & `Bow Shoot` stay `[Deferred]` since 3D weapon quads handle weapon attack arcs).
- **Unarmed vs armed clips (Human):** **`Cross Punch` (`6` frames) is the single default unarmed attack for Humans** (`High Kick` retired from combat; `Lead Jab` dropped). Armed humans suppress body punch animations while `weapon-cards.ts` drives 3D weapon swings over `Idle`/`Running`.
- **Skeletons (Slice 8 — Standalone Pre-Dressed Mobs):** Modular `ActorSheet` gear layering on Skeletons is skipped due to limb-frame drift on skinny bones. Owner-picked **`Skeleton Crypt B` (`415ecdec-0223-476a-b018-22f9ab889dbf`, `game/public/mobs/skeleton.png`, `20×8` `96×96` sheet)** is the standalone `8`-dir default `Skeleton` enemy (`Idle`, `Running`, `Cross Punch`, `Falling Back Death`), and pre-dressed equipped Skeleton mob variations are `[Deferred]`.
- **8-dir standard & Mandatory Owner Selection Gate:** Stay **8-direction** throughout alpha and release (never hide diagonals). Generate **`3` static candidates** for new world/loot sprites (props, veins, tiles, tools, weapons, creatures) and **`2` distinct icon views** for approved armor icons; for **worn armor (`make_item`)**, generate **`2` distinct structural variants (`A`/`B`)** shown in **`Front` (`S`), `Diagonal` (`SE`), `Side` (`E`), and `Back` (`N`)** views before `dress_animation`.
- **Botrun Sprite Picker UI Standard (Mandatory for ALL Pickers):** Every `generative_ui` Sprite Picker must always include:
  - **Multi-Pick** (`A/B/C` toggleable independently) + 1-click **`Use All`**, **Mark Redo** (both **`Redo All`** and **per-variant multi-select Redo**), and a per-asset **Comment bar**.
  - **Actual Intended Terrain Backdrop** (real Botrun pixel-art grass/road/water/biome tiles, not flat colors) + a dedicated **Panoramas & Vignettes Tab** showing asset combos in context alongside the **Separated Sprites** quality tab, plus **Copy Sprite Picks Summary**.
- **Multi-Picked Variants → Sub-Grades:** Multiple approved world prop variants become map scatter variety (`-a/-b/-c`); multiple approved item variants (`fish`, `bait`, etc.) become distinct stackable **Low / Mid / High** parameter grades (price, stats, difficulty, yield, or bait perks).
- **Water Terrain Tilesets (`create_topdown_tileset`):** Generate `64×64` Pro Wang Water Tilesets (`mode="pro"`, `view="high top-down"`, `transition_size=0.25`; temperate sets chain `upper_base_tile_id` to `21940b27`'s meadow grass `3f3719ee-fb69-411d-aa2a-a8923036d9da`) through the `3`-candidate gate.
- **Library rule:** Only owner-picked, finalized objects saved in the PixelLab Objects library (at native pixel scale) plus hand-made UI are used in game — never unpicked candidates awaiting review.

## Asset tool alternatives

- **[Proposal] Independent asset tools:** Evaluate Retro Diffusion for scenery and Spritesheet AI for eight-direction creatures with fixed appearances. Compare output at the game's native scale before importing it.
- **[Proposal] Modular gear acceptance test:** Require a transparent glove layer that stays aligned to the existing `96x96` human rig across all eight directions of `Running` and can be equipped on its own. PixelDoll is a candidate for evaluating a different interface to PixelLab's equipment workflow.

## Scenery, camps & ambient motion

- **Terrain & road:** Flat rolling `3 × 1280×2048` (`2×`-wide, road radius unchanged `~28–34px`) procedural road treadmill painted with the `64×64` Wildflower Meadow tileset (`21940b27`), organic road shoulders, subtle twin wagon ruts & center-strip grass islands, patchy roadside scuffs, dappled campsite clearings with S-curved turnouts, and 360° grass overhangs (`?editor` keeps `640×3648`).
- **Flat ground & biome shade:** Ditches, banks, and hills stay removed because slopes clip sprites; southern grasslands transition into woodland and deep forest with progressive canopy shade.
- **Foliage & stone clustering:** Grass and flowers grow in single-family/color patches with mixed individual sprites so identical tufts rarely touch and no tuft is heavily overlapped by more than two others. Shorter grass and smaller stones line the road; tall grass and big stones sit further out (with occasional road-edge exceptions).
- **Trees & player occlusion:** Trees grow in single-type groves. For 3D see [Camera modes](CAMERA_3D.md). In Classic they smoothly fade to `24%` opacity whenever trunk or canopy covers the player (retaining full-strength real-time ground shadows and restoring to opaque batched instances once clear).
- **Props & road clearance:** Rocks cluster; bushes form thickets; fallen logs lie beside the trail. Large 8-dir fences line verges and camps (end-on East/West views excluded because they read as tall posts); the smaller early fence runs in short, widely separated stretches. Only barricades may reach onto the road. Grass is cleared around fire pits, firewood, and barricades so camps stay walkable. Stable per-placement depth tiebreaks prevent same-row z-fighting.
- **Off-road & hidden camps:** Sparse camps (`~1` per `2–3` chunks, `≤ 2`-chunk pity floor) sit off-road with subtle dirt turnouts (plus occasional hidden wilderness camps with no turnout), using both tent variants and all 3 fire states (cooking fire with flame/sparks/smoke, embers with weaker glow, cold abandoned pit casting no shadow).
- **Ambient loop cadence:** Native 5-frame PixelLab loops. Fires cycle continuously. Ping-pong forward/back with independent random pauses: grass `7–20s`, flowers `10–24s`, trees/bushes/saplings `12–30s`, tent cloth `60–150s`. Static props (rocks, fences, fallen logs, twigs, branches, gold piles, firewood, barricades, cold pit) never animate. Dropped/bag chests spin through their 8 direction frames; dropped gold piles glisten via warm-white engine glint particles.

### Grasslands & Forest Human-Scale Props (`64px` Bot Reference)

All `41` imported prop sprites (`game/public/meadow/woodland/prop-*.png`, registered in `library.json` with exact pixel-scanned `footprints.json` baselines and rectangular card/atlas/contour-shadow support in `world.ts`) scale realistically to the **`64px`-tall Bot** (`~56–68px` road width), leaning **improvised & hand-made** (`3` variants `A/B/C` kept for `13` families; single-pick `A` for Broken Handcart and `B` for Hunter's Snare / Bone Totem):

| Prop | Biome / Placement | Canvas (vs `64px` Bot) | Craft Style & Botrun Role |
| :--- | :--- | :--- | :--- |
| **Crossroads Fingerpost** (`×3`) | Crossroads fork islands | `72×84` (`1.3×` Bot) | Improvised crooked post + 2–3 nailed scrap-plank arrows & hanging rag strip |
| **Warning Stake / Danger Pole** (`×3`) | Warlord's Pass / Overrun camps / Ambush | `48×76` (`1.2×` Bot) | Sharpened sapling lashed with bone/torn cloth pennant marking danger zones |
| **Wattle / Split-Rail Fence** (`×3`) | Grasslands verges / pastures / camps | `96×64` | Woven hazel branches & lashed rails (waist-to-chest height on Bot) |
| **Improvised Scarecrow** (`×3`) | Grasslands & Meadow pastures | `64×76` (`1.2×` Bot) | Crossed branches, burlap sack head (faceless nod to Bots!), tattered cloth |
| **Broken Handcart / Mule Cart** (`A` only) | Grasslands roadside / Sieged Trader / Coin Ambush | `112×80` | Tipped wooden trader/settler cart with cracked spoked wheel & spilled crates |
| **Weathered Waystone / Milepost** (`×3`) | Grasslands, Meadow & Woodland verges | `48×68` (`1.05×` Bot) | Old mossy carved slab (non-improvised contrast hinting at older kingdoms) |
| **Improvised Trail Gate / Arch** (`×3`) | Biome borders / Warlord's Pass / Wild Detour | `136×104` | Two tall lashed pine trunks + overhead crossbar straddling road entry |
| **Camp Lean-To / Tarp Shelter** (`×3`) | Roadside, Hidden & Abandoned Camps | `112×84` | Slanted sapling frame lashed with twine & patched canvas/hide roof |
| **Camp Drying Rack & Split-Log Stool** (`×3` ea.) | Starter, Roadside & Hidden Camps | `72×68` / `48×32` | A-frame branch rack with hung pelt/jerky + split-log bench beside fire pits |
| **Chopping Stump w/ Embedded Hatchet** (`×3`) | Starter Haven, Camps & Woodcutter clearings | `48×48` | Thick felled stump with embedded hatchet — world pickup granting starter woodcutting Axe |
| **Hollow Mossy Log & Root Arch** (`×3`) | Woodland & Deep Forest | `112×64` | Oversized fallen hollow trunk & mossy roots framing woodland trails & ambushes |
| **Hunter's Snare / Bone Totem** (`B` only) | Deep Forest / Ambush defiles / Wild Detour | `48×72` (`1.1×` Bot) | Twine-tied antler/bone ward marking predator turf |
| **Mossy Stone Shrine / Cairn** (`×3`) | Forest clearings / Duelist ring / Wild Detour | `64×80` (`1.25×` Bot) | Stacked flat trail stones (improvised cairn) & ancient mossy offering pillars |
| **Supply Crates & Banded Barrel** (`×3`) | Sieged Trader / Bandit camps / Camps | `48×48` | Banded barrel & twine-lashed plank crates (waist-high cover / supply dressing) |
