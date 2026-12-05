# Botrun 2D

## Current work log

**2026-12-05 — Alpha.** The current playable Wildflower Meadow build is the project's first alpha.

The phone launcher runs the Vite development server on port 4173. Keep it open and use its Network URL on the phone for live updates during development. A full page reload starts a fresh encounter.

**2026-12-05 — Ambient scenery.** The lit cooking fire and the smouldering embers continuously cycle their five native-size PixelLab frames. The abandoned stone firepit stays still. Other scenery rests between cycles, with independent pauses of 7–20 seconds for grass, 10–24 for flowers, 12–30 for trees and 60–150 for tent cloth.

**2026-12-04 — Grassland encounter trial.** The player taps a destination and runs toward it by default. Both humans move continuously and render on whole pixels. The camera tracks the player's pixel-snapped sprite. Both humans' health bars sit six pixels higher for head clearance. Standing and padded animation frames share a foot anchor so the sprite and health bar stay aligned when poses change. A nearby human NPC gives chase. Both characters automatically strike in melee range, lose HP on hits, and display a level above a black-bordered green pixel health bar. Test in a cozy, lush meadow with a dirt path, short and tall grass, trees, bushes, fallen logs, stones and flowers. Use low-detail, flat-shaded semi-realism with lineless edges or selective outlines. Wildflower Meadow, formerly terrain 3/4, is the sole 64×64 ground tileset. The Full screen button has a transparent background with a light outline and text. The camera follows the player across a 640×3648 reference map, starting in the south with seven human enemies spaced up-road. The dirt trail narrows and widens through uneven bends, with short, widely separated fences aligned to the verge. Southern grasslands give way to denser single-type groves toward the north. Northern groves draw from four saved 256×256 warm green tree variants at native scale. Fallen logs from the current library lie beside the trail. Three roadside camps showcase both saved tent variants and all three saved campfires at native scale. Exposed rocks occur in clusters, and thickets use the five separately saved wild bush objects at native size. Grass grows in dense, adjoining bunches dominated by one color, with occasional related tufts mixed in. Current PixelLab woodland objects render at native scale, including trees. PixelLab ambient loops animate the saved objects at native scale: tree leaves stir, grass and flowers sway, tent cloth ripples, and campfire flames flicker. Nearby instances have staggered playback. Trees grow in groves and grass and flowers in patches of matching type and color. The shared human has eight-direction movement, fighting stance, jab, cross, high kick and falling-back death. On every strike, each human independently picks a random attack animation facing its target. Each defeated NPC drops one randomly selected wooden, red or prismatic chest. Its eight views cycle once every two seconds until the player walks over it. In this trial, pickup removes the chest without inventory storage. Both the player and the human NPC use this character at native scale. The visible figure measures 59–60 game pixels standing and 51–63 while running, excluding the health bar. The production body remains open. Replay, encounter distances and damage are provisional test settings.

The phone preview uses 240×480 as a reference viewport. The fixed canvas left visible margins on the phone. The revised trial keeps integer pixel scaling and extends the visible world to the edges, with controls anchored to the viewport. Verify on device. The production camera size remains open.

**2026-12-04 — PixelLab human walk trial.** Several candidate human bodies have been generated at different canvas sizes. Give every candidate a walk cycle and compare them in the Phaser preview at portrait gameplay scale before choosing a shared body for the Bot and game-controlled humans. Compare proportions, foot placement, and readability in motion. Then add grassland and forest assets to judge the style match, followed by equipped items to test layer alignment and visible star upgrades. The production frame size remains open.

All seven candidates now have a six-frame south-facing walk in the Phaser preview. Use Previous and Next to compare them at the same playback speed. PixelLab padded the original 56px candidate to 64px for animation. Next decision: choose the shared body after reviewing the walks.

Best-performing base prompt so far (adjust the pixel dimensions for each trial):

> Skin-colored male humanoid mannequin wearing beige linen shorts, blank smooth head (faceless), natural adult body proportions, barefoot, relaxed standing pose, arms at sides. low detail. lineless. 56x56px. flat shaded.

## Game description

Botrun is a portrait-mode, top-down fantasy RPG for mobile. You guide one human character, the **Bot**, along an endless, randomly generated road. The Bot runs and fights on its own. You decide how to equip it, which enemy needs attention, when to use an ability, and when to stop at camp. The goal is to see how far this particular Bot and its build can go. Losing the Bot matters because the gear you found and the choices you made have turned a blank character into someone recognizable.

## From a new game to the road

A new game opens on the Bot standing in a quiet launch area. It has a blank face and wears only boxer shorts. There is one active Bot. The opening screen offers two actions, **Run** and **Inventory**. The player can look at their character before setting out, or start immediately.

Pressing **Run** takes the Bot smoothly from the lobby into gameplay. The first stretch is a road through grass fields and scattered trees. Generate the road in sections that join as the Bot advances, so the player experiences one continuous journey. **Endless is the first and primary mode.** The end of a generated section has no timer or mandatory preparation screen.

## What happens on the road

- **Travel and combat.** The Bot follows the road, engages enemies, makes basic attacks, and resumes travelling when a fight ends. A player can watch an ordinary encounter play out without tapping. When several enemies appear, the player can choose a priority target. They can also trigger a weapon ability when its timing matters.
- **Loot and growth.** Defeated enemies award experience and drop loot. Levels and equipment make the Bot stronger. The working design is classless: the player can mix weapons and armor, and the equipped weapon determines its active ability. The stat notes propose **Power, Speed, and Energy** as the main attributes. Exact formulas, costs, and drop rates need playtesting.
- **Visible equipment.** Each wearable item appears independently on the character and follows its animations. A Bot wearing only gloves should still be visibly barefoot, bare-chested, and in boxers. Equipping boots later changes only its feet. Preserve this behavior when designing sprites, inventory slots, and animations.
- **Difficulty.** The road grows more dangerous with distance. Enemy numbers, strength, and equipment are ways to vary encounters. Keep enough visual information on screen for the player to recognize a threat and decide whether to intervene.
- **Camp.** The player can break the journey to inspect loot, change equipment, and prepare. Leaving camp continues the same Bot’s journey from its previous progress. Camp provides a natural stopping point for a short session even when the road itself is endless.

## Drops and chests

Every defeated humanoid drops all the equipment it was wearing or wielding. A bandit wearing gloves and carrying a sword always drops both. It can also drop a chest. Any mob can drop a chest, including animals, and tougher enemies such as bosses have a higher chance.

Chests stay unopened in the inventory until the player taps one. The player can open them while the Bot is running or while camping. In ascending rarity, the tiers are **Wooden**, **Red and Gold**, and **Prismatic**. Higher tiers offer better loot and better odds of valuable items. Even a Wooden chest has an extremely small chance to yield a rare item. A single chest can contain one item, several items, or, rarely, nothing. Exact odds and pickup behavior are open for tuning.

## Equipment stars

Combine three copies of the same equipment at the same star level into one copy at the next level. For example, three 1★ swords of the same type become one 2★ sword. Each star improves the item's stats. The maximum is **5★**. The earlier notes use 0★ for base gear. The size of each stat increase remains open.

## Inventory and gameplay UI

Use the concept screenshots as layout references for a portrait screen. The inventory centers the equipped Bot between two columns of slots. The left column shows head, special, chest, gloves, and weapon 1. The right shows wings, back, pants, boots, and weapon 2. Below the Bot, the item grid highlights matching equipment and offers **Combine**. A tap on an unopened chest in the grid opens it. The concepts also sketch a sell area and shop gesture for possible later use.

The gameplay HUD leaves the center clear for reading fights. Status effects sit at the upper left and the menu at the upper right. The lower area groups thumb-accessible abilities with a named cast or cooldown bar, followed by level, health, energy, experience, currency, and bag access. The 3D artwork, sample values, and PvP/PvE buttons illustrate older concepts. The current game uses top-down pixel art and launches with **Run**.

## Death and Grace

**One Grace is one extra life.** Check the Bot’s available Grace when its HP reaches zero. If it has at least one Grace, consume one and let that Bot survive. If it already has zero Grace, permanently delete that Bot. For example, a Bot with one Grace survives its next defeat with zero Grace remaining. Another defeat at that point ends the character. Starting again creates a new blank-faced Bot in boxers.

Starting Grace, ways to earn it, revival location and health, and whether anything survives across characters are open decisions. Implementing character deletion does not itself settle the rules for a shared stash or account progression.

## Look and feel

### PixelLab master prompt template

Use this template for every PixelLab graphical asset request. Start with the subject, then describe its main color with **warm** and the desired hue. For grass, use **a dark-ish warm green**. Include **summer time** for environment assets.

> [Subject]. [Warm color description].
>
> Semi-realism.
>
> Summer time. *(Environment assets only.)*
>
> Slightly desaturated colors.
>
> Warm lighting.

Use the requested dimensions, view, pose, or animation alongside these style cues.

For very big trees, use a 256×256 canvas and this prompt:

> warm green tree.semi-realism.summer time.slightly desaturated colors.warm lighting. no ground under tree.

The earlier rounded-crown, forked-trunk and spreading-branch generations were review candidates. The game uses the separately saved tree objects in its woodland roster.

### Current sprite trial

Use the character GIF for **body proportions and detail** and the lineup for the **blank face**. Try silhouettes without black outlines. Separate forms with local color, value, and scene lighting. The player and all human NPCs share one body, animation rig, and equipment pool. Keep animation frames aligned for the body and each independently equipped piece.

Start the body comparison with a common walk direction. After selecting the body, test gloves in a walk cycle and compare the character on sunlit grass and a shaded forest floor. Front three-quarter is the intended view for the scene trial. Eight movement directions are the visual target to test. Four remain a fallback if the modular equipment trial proves too costly.

Start with cloth, leather, and iron armor sets and improvised clubs, bows, and shanks. Every star upgrade improves stats and visibly changes both the inventory icon and equipped sprite on players and NPCs. Progress from partial coverage or rough workmanship to fuller coverage, thicker padding, or more refined construction. At 5★ a wood-tier weapon can gain metal fittings while retaining its wooden identity. Compare 0★, 3★, and 5★ gloves and clubs first.

Initial environments are grasslands and forest. Populate them with humans, animals including birds, slime enemies, and skeletons. For the first scene trial, use a forest-edge road, the Bot, a human bandit wearing shared gear, and a slime.

Botrun takes place in a classic medieval fantasy world. Use **semi-realistic HD pixel art** as the visual target. Give stone, wood, cloth, leather, and metal believable weight and lighting while keeping their shapes readable at portrait gameplay scale. Human characters have blank faces. Convey identity through silhouette, posture, animation, and equipment.

Use the project folder **visual references** for art decisions:

- **Main style reference — HD Pixel Art:** Match the environment's pixel density, grounded proportions, sparse ground texture, and directional cast shadows. Translate that treatment into medieval roads, ruins, camps, and villages.
- **Character definition reference (GIF):** Match the level of detail in the animated character. Judge the limbs, gear, and pose at gameplay size and in motion. This is the detail benchmark even when the faceless lineup depicts simpler sprites.
- **Character style reference:** Use the lineup for blank heads, blocky silhouettes, recognizable clothing materials, and the relationship between each color sprite and its normal map. Keep the head featureless as light moves across it.

Use readable pixel art with blocky human proportions, a featureless head, thin outlines, and enough shading to distinguish skin, cloth, leather, and metal. Keep the environment close to the character’s level of detail. The palette can be gritty while retaining color. Lighting, shadows, and subtle fog should help the player pick out the Bot, nearby enemies, and points of interest on a small screen.

The grassy road is the starting setting. The forest bandit camp, winter trader by a fire, and desert tomb are references for how different stretches might feel. Keep the gameplay view uncluttered, with health, level, targeting, and available abilities readable at a glance.

Sprite normal maps are on hold after the Babylon trial. Use the existing color sprites under scene lighting. Choose a shadow technique that fits the mobile frame budget. The visual target is dynamic light and shadow on pixel art and can be achieved independently of ray tracing. Use particles for enchant effects and environmental details such as campfire smoke and rising sparks.

## Guide for development

Build in **Phaser** for portrait mobile play, with a desktop preview for iteration. The intended art workflow uses PixelLab and modular equipment layers. The existing tap-to-move scene is a setup preview. The game’s movement is automatic.

A useful **first playable test** is one continuous loop: start in the lobby, press Run, encounter enemies, intervene in a fight, earn a wearable item, equip it at camp, and see it on the Bot as the journey continues. Gloves make a good first test because they expose alignment problems during both running and attacking. Test both zero-HP outcomes using the same encounter. This is a suggested development milestone.

Use the latest player-approved decisions in this guide when older notes disagree. Timed rounds, ranked PvP, fixed arenas, a node map, shops, and fusing different weapon types are earlier or possible later ideas. Combining matching gear to gain stars is confirmed. Enchant particles are part of the art direction. The rules for applying enchants are still open.

Before building systems that depend on them, settle how the player enters camp, when loot can be collected or equipped, how Grace is obtained, and exactly what a new Bot inherits. Keep those decisions open in the meantime.

## Babylon.js 2.5D rendering experiment

The `botrun-2.5d` branch runs a portrait WebGL 2 comparison against the Phaser alpha. The choice of production engine remains open. The experiment retains the 640 × 3648 meadow, its painted road and 2,223 seeded scenery placements. A fixed orthographic camera follows the player across an XZ terrain mesh. The road and meadow share one flat ground plane. The ditch, banks and hills were retired after slopes clipped tree and prop sprites.

Tap the terrain to run. One hostile human chases within 100 reference pixels. Both humans animate in eight directions, strike automatically in melee range and display health above their heads. Replay resets the encounter. The southern roadside camp has fire, smoke, sparks and a flickering local light. The Night and Day controls switch the ambient light and sun. Tree billboards use a root anchor measured from the visible pixels of each animated sheet. Six diagonal fallen-log variants lie close to the ground so their shadows follow their painted length. Horizontal logs retain their original presentation. The owner confirmed smooth camera movement on the phone. On desktops with a mouse or trackpad, the meadow renders at one framebuffer pixel per art pixel. The browser moves the canvas in physical display pixels between whole-art-pixel camera steps. A one-pixel border covers the edges during these shifts. Touch devices retain their existing camera presentation. Trees and solid props cast shadows from their current frames. Grass and flowers receive light and shadows but do not cast shadows. The two active fires cycle continuously. Trees, grass, flowers and tent cloth play their original five-frame ambient sheets forward and back, with an independent random pause per placement using the Phaser timing ranges above. The abandoned firepit stays still. The player, tree and rock normal-map trials have been removed. Character travel follows continuous terrain coordinates. The camera follows directly and stops on arrival. Its viewport edges align to whole framebuffer pixels, so stationary scenery keeps the same pixel alignment throughout a pan.

The production build passed TypeScript checks and loaded in headless Chrome. Portrait testing verified uphill movement, mutual damage, defeat, and all three particle systems at the camp at night. Software WebGL rendering ran around 18–20 FPS at 312 × 480. Physical phone performance and the production engine choice still need an on-device review.

The owner confirmed that the scrolling scan lines and human sprite flicker are gone. The sun is higher for shorter shadows. Its shadow grid stays aligned to world geometry and refreshes on every rendered frame to address the brief shadow flicker during camera movement. Both active campfires now cast local shadows from nearby humans and scenery, visible most clearly at night. Fire particles share the light of their source. Human animations use one nearest-neighbor sprite sheet with fixed-size cells and a shared foot anchor. The human cards display the painted frames directly and cast silhouettes onto the world. A uniform tint follows daylight, night and proximity to fire. Humans no longer receive projected shadow patterns on their bodies. Running plays at 12 frames per second. The two active fires use frame-matched emissive masks for flames and embers. The daylight campfire shadow contribution is 67.5%, increased from 45%. At night it remains 95%.
