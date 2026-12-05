# Botrun 2D

Use the owner's latest decisions when older notes disagree. **Proposal**, **Open** and **Experiment** mark anything not yet confirmed.

## Core game

Botrun is a portrait-mode, top-down fantasy RPG for mobile, set in a classic medieval fantasy world. You guide one human, the **Bot**, along an endless, randomly generated road. The Bot runs and fights on its own. You decide how to equip it, which enemy to prioritize, when to use an ability, and when to stop at camp. The goal is to see how far this Bot and its build can go. Losing it matters because its gear and your choices turned a blank character into someone recognizable.

### Start and the road

- A new game opens in a quiet launch area. The Bot has a blank face and wears only boxer shorts. There is one active Bot. The screen offers **Run** and **Inventory**.
- **Run** moves the Bot smoothly into gameplay. The first stretch is a road through grass fields and scattered trees. Sections are generated as the Bot advances, so the journey feels continuous. **Endless is the first and primary mode**, with no timer or mandatory screen between sections.
- **Travel and combat.** The Bot follows the road, fights enemies with basic attacks and resumes travel. An ordinary encounter plays out without input. The player can choose a priority target and trigger the equipped weapon's ability.
- **Difficulty** rises with distance through enemy numbers, strength and equipment. Threats must stay readable on a small screen.
- **Camp** lets the player inspect loot, change equipment and prepare. Leaving camp continues the same journey.

### Growth and loot

- Defeated enemies award experience and drop loot. The design is classless: weapons and armor mix freely, and the equipped weapon sets the active ability. **Proposal:** Power, Speed and Energy as the main attributes. Formulas, costs and drop rates need playtesting.
- **Visible equipment.** Each wearable item appears independently on the character and follows its animations. A Bot wearing only gloves is still barefoot, bare-chested and in boxers. Equipped layers are composited offscreen onto one per-actor sprite sheet on spawn/equip change (keeping 1 mesh, 1 draw call and 1 shadow caster per human).
- **Drops.** Every defeated humanoid drops all equipment it wore or wielded. Any mob, animals included, can also drop a chest. Tougher enemies have better odds.
- **Chests** stay unopened in the inventory until tapped, while running or at camp. Tiers in ascending rarity: **Wooden**, **Red and Gold**, **Prismatic**. A chest holds one item, several, or rarely nothing. Even Wooden has a tiny chance of a rare item. **Open:** exact odds and pickup behavior.
- **Gold.** A single coin with its PixelLab glisten is the currency HUD icon. Gold coin piles are ground drops. **Open:** currency values, drop rates and uses.
- **Equipment stars.** Three copies of the same item at the same star level combine into one at the next level, up to **3★** for now (5★ deferred). Base gear is 0★ (partial cover) → 1★ (full cover) → 2★ (thick full cover) → 3★ (thick padded full cover). Each star improves stats and visibly changes both the inventory icon and the equipped sprite. **Open:** size of each stat increase.

### Inventory and HUD

The inventory centers the equipped Bot between two 5-slot columns (prototype layout follows `Botrun/UI/1762974821916.jpeg`, replacing `spec.` with `shoulders` and omitting sell/shop). Left: head, shoulders, chest, gloves, weapon 1. Right: wings, back, pants, boots, weapon 2. No belt or hair slots for now. Armor and capes (`head`, `shoulders`, `top`, `hands`, `back`, `bottoms`, `shoes`) use PixelLab `character_equipment` layers; **wings** are a separate simple animated sprite on the back. Below, the item grid highlights matching equipment and offers **Combine**. Sprites inside inventory and equipment slots scale proportionally to fill the available slot space (keeping crisp pixel rendering). Tapping an unopened chest in the grid opens it. A sell area and shop gesture are possible later additions.

The gameplay HUD keeps the center clear. Status effects sit upper left, the menu upper right. The lower area groups thumb-reachable abilities with a cast or cooldown bar, then level, health, energy, experience, currency and bag. Concept screenshots are layout references only. Their 3D art, sample values and PvP/PvE buttons are outdated.

### Death and Grace

One Grace is one extra life. At zero HP, a Bot with at least one Grace consumes one and survives. A Bot with zero Grace is permanently deleted. Starting again creates a new blank Bot in boxers. **Open:** starting Grace, how to earn it, revival location and health, and whether anything (stash, account progression) carries across characters.

### Open before dependent systems

How the player enters camp, when loot can be collected or equipped, how Grace is obtained, what a new Bot inherits, and how enchants are applied. Enchant particles are part of the art direction. Timed rounds, ranked PvP, fixed arenas, a node map, shops and fusing different weapon types are earlier or possible later ideas, not current design.

## Look and feel

- **Target:** semi-realistic HD pixel art, top-down front three-quarter view. Stone, wood, cloth, leather and metal have believable weight and lighting while staying readable at portrait scale. Lighting, shadows and subtle fog help the player spot the Bot, enemies and points of interest.
- **References** (project folder *Visual references*): the HD Pixel Art environment sets pixel density, grounded proportions, sparse ground texture and directional cast shadows. The character GIF is the detail benchmark for limbs, gear and pose in motion. The faceless lineup sets blank heads, blocky silhouettes and readable clothing materials.
- **Humans** have blank, featureless heads and convey identity through silhouette, posture, animation and equipment. The player and all human NPCs share one body, rig and equipment pool, with frames aligned for the body and every equipped piece. Eight movement directions are the target. Four remain a fallback if modular equipment proves too costly.
- **First content:** cloth, leather and iron armor; improvised clubs, bows and shanks. Star upgrades progress from rough or partial coverage to fuller, more refined construction (e.g., a 3★ wooden weapon may gain metal fittings while staying wooden). Compare 0★ and 3★ gloves and clubs first.
- **Environments:** grasslands and forest first, with humans, animals including birds, slimes and skeletons. Forest bandit camp, winter trader and desert tomb references suggest later stretches.
- **Effects:** particles for enchants and environmental details such as campfire smoke and sparks. Sprite normal maps are on hold. Choose shadow techniques that fit the mobile frame budget.

### PixelLab

Use PixelLab's API or MCP for all PixelLab work. Every graphical asset prompt starts with the subject, then its main color described as **warm** with the desired hue (grass: **a dark-ish warm green**), then:

> Semi-realism. Summer time *(environment assets only)*. Slightly desaturated colors. Warm lighting.

Add the requested dimensions, view, pose or animation. Very big trees use a 256×256 canvas and: *warm green tree. semi-realism. summer time. slightly desaturated colors. warm lighting. no ground under tree.*

Confirmed production human base body (64×64, PixelLab character `e4c8a309-ec5d-464e-a370-4436361e1f7d`): *Skin-colored male humanoid mannequin wearing beige linen shorts, blank smooth head (faceless), natural adult body proportions, barefoot, relaxed standing pose, arms at sides. low detail. lineless. flat shaded.* **Open:** modular weapon pipeline (**Proposal:** unarmed base weapon-swing animations + standalone weapon sprites snapped to per-frame hand sockets and baked into the actor sheet).

The game uses only objects saved in the PixelLab Objects library, at native scale, plus hand-made UI. Unfinished PixelLab candidates awaiting review are not used.

## Development

Babylon.js (WebGL 2, `botrun-2.5d`) is the production engine for the foreseeable future. The earlier Phaser files (`game/meadow.js`, `game/main.js`) are retired and no longer maintained. **Open:** production camera size.

A suggested first playable test is one loop: lobby, Run, encounter, intervene, earn a wearable item, equip it at camp, and see it on the Bot. Gloves are a good first item because they expose alignment problems while running and attacking. Test both zero-HP outcomes in the same encounter.

The phone preview (`Preview on phone.cmd`, `npm run phone`) runs the Vite dev server on all interfaces, port 4173. Open its Network URL on the phone over the same Wi-Fi (currently http://192.168.1.121:4173/). It reloads automatically on every change, and a reload starts a fresh encounter. Vite allows only one dev server per project, so a running `npm run dev` blocks the phone preview. Close it first.

**Map editor (dev only, desktop).** Open the running dev server with `?editor` on the PC (http://127.0.0.1:4173/?editor). It edits the live meadow scene, so lighting, shadows, depth and night look final.
- **Palette:** every placeable PixelLab object, grouped by category and group, with thumbnails.
- **Tools:**
  - Select: click to pick, click again to pick the object behind, Shift-click to add, box-drag, drag to move, arrows to nudge.
  - Place.
  - Paint: a brush with radius, density and spacing. It mixes the picked sprites, avoids identical neighbours, and can keep off the road.
  - Erase: filtered by palette selection, category or everything.
  - Variant, rotate (fence and barricade directions), duplicate and delete.
  - Scale: dragging a selection's knobs scales it, anchored at the opposite side (Alt: the center). Corner knobs keep the proportions unless Shift is held; side knobs stretch one way. Multi-selections also scale their spacing. Snap scale (on by default) keeps 0.25 steps so pixels stay even. The panel also has a scale field and Reset scale.
- **Editing:** undo and redo, night, a grid and road overlay, pan and zoom.
- **Save:** writes `game/experiment/placements.json` through a dev-server endpoint (`game/vite.config.mjs`, local requests only). It first copies the old file to `.botrun-editor/placement-backups/`. The page then reloads, and the phone preview updates too.
- **Conflict guard:** Save checks that the map on disk is still the one the editor loaded (a SHA-256 of the parsed list). If another tab or tool changed it, the editor warns and asks before overwriting.
- **Test saves:** `?editor&testSave` saves to `.botrun-editor/editor-test/placements.json` instead. Testing must never write, restore or clean up the live `placements.json`; the owner edits it live.
- **Scope:** the editor code (`game/experiment/editor.ts`) is not in production builds.
- **Campfires** follow moves, scaling and undo live in the editor. Each fire places its sparks, flame and smoke at the painted flame center, measured from its emission mask and offset by the placement's position and scale. Its light sits over the painted bed.
- **Placement format:** `[id, x, row]`, plus optional `scaleX, scaleY` (missing means 1). Sprites scale about their foot, so they stay grounded with matching shadows. Scaled campfires scale their light range, intensity and particles.

## Current build: Wildflower Meadow (alpha)

The playable Wildflower Meadow encounter is the project's first alpha. It is a test scene, not the automatic-run game: the player taps a destination and the Bot runs there.

- **Map:** 640×3648 reference pixels, flat ground, a dirt road that narrows, widens and bends. Southern grassland gives way to denser northern groves. Wildflower Meadow is the sole 64×64 ground tileset. The ditch, banks and hills were removed because slopes clipped sprites.
- **Encounter:** the player starts in the south and slowly regenerates HP while out of combat (4 s after last hit/strike). Seven hostile bandits patrol along the road (increasingly better randomized gear further north), chasing within 100 reference pixels and respawning 30 s after defeat with freshly rolled equipment. Humans move continuously in eight directions on whole pixels, strike automatically in melee range, show a black-bordered green health bar, and have a falling-back death. Running plays at 12 fps. Defeated bandits drop a gold pile, every piece of equipment they wore onto the ground, and randomly a spinning 8-direction chest (Wooden, Red & Gold, or Prismatic) that also spins in the inventory until tapped to open. Replay appears on player death. Distances, regen and damage are provisional.
- **Camera:** follows the player directly and stops on arrival, with edges aligned to whole framebuffer pixels. Desktops with a fine pointer render one framebuffer pixel per art pixel and shift the canvas by physical display pixels between art-pixel steps. Touch devices use integer scaling that fills the screen, with controls anchored to the viewport.
- **Controls:** Bag (`I`/`Tab`, showing item count), Full screen (falls back to filling the page where the browser has no fullscreen API), Night/Day and Replay. Buttons are text only, with no fill or border, and a thin dark outline keeps them readable.
- **Scenery:** grass and flowers grow in patches dominated by one family and color, with individual sprites mixed so identical tufts rarely touch. Shorter grass and smaller stones line the road. Tall grass and big stones grow further out, with occasional exceptions near the road. Trees grow in single-type groves. Rocks cluster, bushes form thickets, fallen logs lie beside the trail. Large eight-direction fences stand along selected verges and camps. Their end-on east and west views are not used because they read as tall posts. The smaller earlier fence lines the road in short, widely separated runs. Barricades partly block a road or camp entrance. Firewood stacks sit beside fires. Grass is cleared around fire pits, firewood and barricades so each camp reads and stays walkable. Grass is thinned so no tuft is heavily overlapped by more than two others. Only barricades may reach onto the road. Each placement has a stable depth tiebreak so overlapping sprites on the same row do not z-fight.
- **Camps:** three roadside camps use both tent variants and all three campfires. The northern cooking fire has a flame, sparks, smoke and a flickering light. The southern embers give a weaker glow, sparse sparks and smoke. The abandoned middle pit is cold, stands fully on the ground and casts no shadow.
- **Campfire shading:** fire sprites are unlit, so the painted flame is unchanged in daylight. At night the hot core brightens and the outer rim darkens slightly. Fire light tints nearby humans and casts local shadows (67.5% strength by day, 95% at night).
- **Daylight:** steady warm sun from the upper left. Shadows fall toward the lower right and start at each object's base. All shadows are real-time shadow-map silhouettes, with no painted shadows or contact rims. Humans and solid props (trees, tents, fences, barricades, firewood, logs, chests, fire-pit rims) cast from their current alpha-tested frames. Objects with depth cast through hidden shadow-only copies, so each shadow starts inside the object, behind the sprite, and only its far part shows. **Stones, boulders, bushes and straight logs** use a copy of their card set back into the footprint by a per-sprite **shadow depth** (sprite rows) and shortened by a **shadow height** factor. **Fences, barricades, firewood and tents** use a caster rebuilt from the sprite's base line: each pixel column stands where the base under it touches the ground. The base line joins the posts and stack bottoms that reach lowest, so a diagonal fence gets a diagonal caster, and neighbouring columns join into one continuous ribbon so no light leaks between them. These casters use the base frame, so tent cloth animation does not move the shadow. Humans, trees and diagonal logs cast from their visible card. Defaults: stones 20% of sprite size back at 85% height, bushes 15%, firewood 12% at 90%, straight logs 12%, tents 5%, fences 0, barricades, twigs and branches 2 rows. The editor tunes depth and height per sprite (every copy) with live preview and saves overrides in `game/experiment/shadows.json`. The sun uses a small negative depth bias and no normal bias, so shadows touch the contact instead of starting a few pixels below. Grass, flowers, twigs, branches, fire pits, flames and smoke cast none. Sprite cards are lit from the sun-facing side so painted fronts keep their brightness. Diagonal fallen logs and tents lie partly along the ground so their shadows follow their painted footprint.
- **Night:** dim blue ambient light. Small groups of fireflies appear intermittently, every 12–30 seconds.
- **Ambient animation:** native five-frame PixelLab loops. Fires cycle continuously. Grass (7–20 s pauses), flowers (10–24 s), trees, bushes and saplings (12–30 s) and tent cloth (60–150 s) play forward and back with independent random pauses. Rocks, fences, fallen logs, twigs, branches, gold piles, firewood, barricades and the abandoned pit have no animation, in PixelLab or in the game. Dropped chests turn in place by cycling their eight direction sprites (both on the ground and in the inventory). Dropped gold piles glisten through engine particles instead: a few tiny warm-white glints per second pop and fade at random spots on the pile.

## Build log

- **2026-12-04** — PixelLab human walk trial: seven candidate bodies compared in a six-frame south walk. Grassland encounter trial built in Phaser.
- **2026-12-05** — Alpha declared. Ambient scenery and Phaser daylight shadows. Babylon 2.5D experiment: flat meadow, pixel-stable camera, campfire lights and shadows, unified human sprite sheet. The owner confirmed smooth camera movement, no scan lines or sprite flicker, and that the flat meadow and scenery alignment work on the phone. Software WebGL ran at about 18–20 fps at 312×480.
- **2026-12-05** — Meadow camps and roadside scenery (Babylon build): new PixelLab grass, stones and trees; large fences, barricades and firewood; per-fire particles and unlit fire shading; fireflies; Full screen; gold HUD and pile drops; ambient loops for new scenery.
- **2026-12-05** — Dev map editor (`?editor`), scaled placements, base-line ribbon & offset shadow casters (`shadows.json`), Phaser prop shadows (`meadow.js`), and local PixelLab MCP bridge (`tools/pixellab-mcp-bridge.mjs`). Physical phone review passed (visuals and performance look and work well); current placements and fence scales are approved as-is.
- **2026-12-06** — Wearable equipment prototype: offscreen per-actor sprite-sheet compositor (`game/experiment/equipment.ts`), prototype portrait inventory (`game/experiment/inventory.ts`, 6-column grid with proportional slot scaling, live Bot preview, 3-of-a-kind Combine, tap-to-open spinning chests), `tools/pack-equipment.ps1`, and all 4 Cloth Hands tiers (`0★–3★`) dressed across all 160 frames (`game/public/equipment/`). Added 7 respawning road bandits (30 s, randomized gear, visible 2× ground gear drops + random spinning 8-dir chest drops) and slow out-of-combat player HP regen.

## Current work

**Stopped at (2026-12-06, 00:43):** Cloth Hands (`0★–3★`) animated wearable pipeline (approved in test play), prototype inventory with proportional slot fit, 7 respawning road bandits with randomized gear & 2× ground drops, spinning 8-dir chests (ground + inventory), and out-of-combat HP regen are live and pushed. `npm run build` passes cleanly; `69.5` PixelLab generations remaining.

**Next:**
- Quick check on the latest additions (spinning chests, 7 respawning bandits, HP regen, scaled ground/inventory glove sprites).
- Expand wearable gear: remaining Cloth armor slots (`head`, `shoulders`, `chest`, `pants`, `boots`), PixelLab 32×32 item icons, and the modular weapon hand-socket pipeline *(top up PixelLab credits before dressing full new sets)*.
- Continue the first playable loop (lobby → Run → camp equip → zero-HP / Grace test).
