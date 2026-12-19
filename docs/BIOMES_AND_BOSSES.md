# Botrun 2D — Boss Encounters, Biome Catalog & Static Mini-Locations

Read this file when working on Boss fights, the top-screen Boss Health Bar HUD (`#boss-hud`), Biome design & streaming (`Sakura Forest`, `Blood Forest`, `Undead Forest`, and upcoming biome concepts), modular static mini-location stamps, or the Undead Forest **Grave Robbing** gathering mechanic.

For road treadmill & `EPB` horde rules, see [WORLD_AND_PVE.md](WORLD_AND_PVE.md). For PixelLab style & the mandatory 3-candidate sprite gate, see [ART_AND_PIXELLAB.md](ART_AND_PIXELLAB.md) and [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md).

---

## Boss System & Top-Screen Pixel-Art HUD

### Core Boss Encounter Rules
- **Halts northbound auto-run:** Entering a Boss encounter stops the Bot's automatic northbound road march until the Boss is dead.
- **Active arena control:** While auto-run is halted, the Bot still auto-attacks within range and the player retains full tactical control:
  - Tap-to-steer / kite within the encounter clearing (clamped to arena bounds so dodging never despawns the chunk).
  - Target switching (when Bosses summon adds), `W1`/`W2` skills, Parry `COUNTER!` QTE, `Gold Shots`, and `Golden Potion`.
  - **`Divine Rescue` vs Bosses *(Slice 13)*:** `Divine Rescue` (`1 Grace`) wipes summoned minions and deals heavy capped chunk damage + brief stagger to Bosses rather than instant one-shot kills (`[Open]` exact chunk %).
- **Victory & resumption:** Killing the Boss plays a signature death sequence, drops guaranteed high-tier rewards (`2★–3★` Boss Chest / Biome Trophy + `Gold Shots` `5–10` + guaranteed **`1–3` Chaos Gems** randomly rolled with higher `2`/`3` odds on tougher bosses + high Relic/Grace odds), dismisses `#boss-hud`, and smoothly resumes northbound auto-run.
- **Boss scale (`≥ 2×64 px`):**
  - Bosses stand **at least `2×` Bot height (`≥ 128×128 px` figure on `160×160`–`256×256` canvas)** in `8-direction` `low top-down` warm HD pixel art.
  - Keep matte `StandardMaterial`, upward `(0, 1, 0)` normals, `receiveShadows = false`, real-time ground sun shadows, and dedicated `ActorSheet` / Boss billboard rendering.

### Top-Screen Pixel-Art Boss Health Bar (`#boss-hud`)
- **Placement & safe clearance:**
  - Anchored at **top-center** of the portrait screen during active Boss fights (`1:1` integer pixel scaling).
  - Sized to clear `#top-left` (`Distance · Biome` / buffs) and upper-right `MENU / SOUND / PAUSE`, sitting behind `#inventory` when the left-docked bag is opened.
- **Animated ornamental accessories:**
  - Framed in bespoke medieval pixel art with **thematic accessories** flanking or crowning the bar (e.g., drifting sakura branch crests, bone/fang trophies, or flickering crypt lanterns/skulls matched to the Boss/Biome).
  - Accessories run **subtle micro-animations** (`3–5` frame ambient loop: gentle sway, breathing glow, or ember/petal pulse) plus reactive hit-shake and white damage-trail drain on heavy strikes.
  - Displays **Boss Name** (and short epithet/title) cleanly integrated with the frame.

### Boss Audio, VFX & Telegraphed Specials
- **Bespoke SFX (`audio.ts`):** Every Boss requires `2–4` round-robin samples per action via PixelLab `create_sound_effect` (intro roar/stinger, heavy basic strikes, special charge cue, signature impact, defeat collapse).
- **Readable telegraphed VFX (`vfx.ts`):**
  - Special abilities project clear **`0.7s–1.1s` ground danger telegraphs** (cones, charge lanes, shockwave rings, or hazard pools) + enemy cast bar, using resident pooled meshes/particles (`disposeOnStop = false`).
- **First Boss tuning guardrail:**
  - Keep the **First Boss** grounded, readable, and fun — **do not over-engineer it**.
  - Limit its kit to `1` solid basic attack + `1–2` clearly telegraphed specials with fair early-run numbers: challenging enough to reward dodging and `W1`/`W2` timing, never punishingly complex.

### Mandatory 2-Stage Boss Approval Workflow
1. **Stage 1 — Boss Pixel Concept Gate (`2` Pixel Concepts Each):** Generate **`2` static pixel-art concepts** per Boss candidate via PixelLab V3 Pro Flash (using Botrun's visual prompting rules — never legacy V1 models, zero animation yet) for owner review and pick.
2. **Stage 2 — Rotations & Animation:** Only after the owner picks `1` static Boss sprite, expand rotations (`8`-dir) and animate combat clips.

---

## Boss Roster & Shelved Static Pixel Art (`[Deferred]` — Shelved, Not Implemented Yet)

All `12` Boss concepts below passed owner pixel-art selection (`2026-12-17`) and are shelved locally in `art-drafts/shelved-bosses-and-undead/bosses/` (`manifest.json`). **Do not implement or animate until requested**; when implementing a Boss, pass its `source_image_id` into `create_character_pro_flash` for `8`-dir rotations.

### 1. First Boss Roster *(Early Road Milestone — Fun, Readable, Fair)*
- **1A — Elder Ironhorn Hart (`144×144 px`, Pick `B`: `source_image_id` `d97674d9-c439-5ab4-9ee2-b66bbef07580`):** Towering ancient woodland stag crowned with mossy crown antlers and snapped iron chains.
  - *Kit:* Wide antler sweep + **`0.9s` Timber Line Charge** (briefly self-stuns if side-stepped into a tree/boulder) + **Hoof Stomp** (short radial dust shockwave).
- **1B — Hollow-Oak Briar Warden (`144×144 px`, Pick `Both`: `e2405dd1-850a-57dd-a5e6-ada912200fd4` & `e988a187-161e-5641-9e1b-c2f46cfcaf09`):** Hulking mossy treants (stone-shrine chest variant + glowing amber-resin hollow variant).
  - *Kit:* Slow heavy bough cleave + **Thorn-Root Snare** (`0.9s` sprouting ground circles that slow/root) + **Timber Overhead Slam** (narrow frontal line smash).
- **1C — Big Gorrik, Brigand Executioner (`128×128 px`, Pick `A`: `8d0ec048-7a9a-5491-91bc-2b89845134cb`):** Giant faceless bandit champion (`2×` human bulk) wearing bear-pelt cloak over strapped iron plates with an iron-banded log maul.
  - *Kit:* Heavy maul swing (clean Parry `COUNTER!` window) + **Crater Leap** (`0.85s` circular slam) + **Raid Horn** (once at `50% HP`, calls `2` weak Raiders).

### 2. Sakura Forest Boss Roster
- **S1 — Awakened Shrine Komainu (`144×144 px`, Pick `B`: `6003f4ee-2ecd-55c5-a4e3-2ef0c7b6ccac`):** Mossy limestone guardian lion with bronze collar bell and blooming pink sakura branches growing from stone shoulder fractures.
  - *Kit:* Stone claw combo + **Petal Gale Ring** (expanding wind-and-petal donut AoE with a safe eye near the boss) + **Ruins Pounce** (telegraphed leap slam).
- **S2 — Lacquered Pavilion Sentinel (`128×144 px`, Pick `Both`: `6c658b37-24c7-5fc8-98a9-d2739429e370` glaive & `698c4051-d5a1-5705-ad84-96a239b4b109` nodachi):** Towering faceless dark-wood & bronze shrine warrior constructs.
  - *Kit:* Sweeping `2H` arcs + **Blossom Draw-Slash** (`0.9s` pale-crimson line telegraph → rapid dash cut trailing falling petals) + **Ward Stance** (brief frontal block).
- **S3 — Great White Shrine Fox (`144×128 px`, Pick `B`: `cbfffdcf-170f-5f35-a877-ee099f272af1`):** Five-tailed ivory-blush kitsune guardian wearing shrine cloth harness and warm amber spirit lanterns.
  - *Kit:* Swift bite/tail sweep + **Foxfire Fan** (`3–5` slow drifting amber-blue spirit orbs) + **Petal Vanish** (bursts into sakura petals to reposition and pounce).

### 3. Blood Forest Beast Boss Roster *(SFW / Non-Gore Creepy Apex Predators)*
- **B1 — Chain-Broken Dire Warg (`160×128 px`, Pick `B`: `7da33393-b9f4-56c1-9171-8add6ca18515`):** Giant gaunt soot-grey warg matted with crimson autumn leaves and snapped front-leg iron shackles.
  - *Kit:* Savage bite lunges + **Predator's Leap** (`0.85s` long shadow/line telegraph applying Bleed DoT) + **Pack Howl** (brief radial slow + calls `2` hungry wolves).
- **B2 — Bone-Crested Stalker (`144×160 px`, Pick `A`: `fd1afe02-62ce-557e-a228-d1f095d8a930`):** Towering gaunt woodland beast crowned by a wide bleached elk skull and curved horn claws (zero gore).
  - *Kit:* Double-claw rake + **Splinter-Bone Thrash** (frontal cone of kicked earth & dry bone shards) + **Mist Ambush** (retreats to clearing edge and rushes across).
- **B3 — Crimson-Bramble Greatbear (`160×160 px`, Pick `B`: `8e87cec0-4162-52b6-9591-3bb409506e6b`):** Colossal soot-umber bear wrapped in crimson-leaved briar branches and bleached antler skulls.
  - *Kit:* Crushing paw maul + **3-Beat Tremor Slam** (escalating frontal shockwaves) + **Bramble Bulldoze** (wide forward trample scattering dry branches).

### 4. Undead Forest Rotating Boss Roster *(Rolls `1` Per Undead Stretch/Run)*
- **U1 — The Gravekeeper Colossus (`144×144 px`, Pick `A`: `3fa2125d-5bf3-54d5-aedc-ccf1d772aef7`):** Hunched faceless shroud-cloaked giant carrying a carved tombstone slab on shoulder, iron shovel-polearm, and glowing lantern on chain.
  - *Kit:* Wide shovel cleave + **Headstone Drop** (slams a temporary stone obstacle) + **Open the Earth** (dredges `2` Skeletons from the ground).
- **U2 — Risen Barrow-King (`144×144 px`, Pick `A`: `df053250-c315-588a-9f58-1c3d15e4f661`):** Towering skeletal warlord with exposed skull/ribs/limbs showing through rusty old royal iron-and-gold armor, heavily ripped tattered crimson-red cloak, `1H` ancient broadsword, and royal crest shield.
  - *Kit:* Sword-and-shield combo + **Barrow Wave** (telegraphed crimson-green ground shockwave) + **Royal Shieldwall** (brief frontal shield block + summons `3` marching Skeletons).
- **U3 — Ossuary Cenotaph Priest (`128×144 px`, Pick `B`: `bd1c5bd3-b08e-55fb-9dbc-3c4f8c3af110`):** Towering skeletal high priest in hooded umber-violet liturgical robes holding an iron staff topped with a glowing pale green spirit lantern.
  - *Kit:* Ranged spectral bolts + **Choking Fog Pool** (`0.9s` ground zones that slow & drain EP) + **Bone Palisade** (telegraphed ring of bone spikes).

---

## Biome Architecture: Procedural Terrain + Static Mini-Locations

### Shared Biome Formula (Mandatory Across All Biomes)
- **Grounded medieval-fantasy visual unity:** Every biome obeys Botrun's warm, slightly desaturated semi-realistic HD pixel art (`low top-down`, human-scale props vs `64px` Bot).
- **Procedural 3-chunk base (`world.ts`, `ground.ts`, `director.ts`):**
  - Streams on the `3 × 1280×2048` rolling chunk ring using the live **Dual-Atlas Biome Streamer** (`SceneryAtlas ≤ 2` LRU textures: `Current` + `Incoming` with full `.dispose()` on eviction, and `768px` FBM+dither biome border crossfades).
  - Applies biome-specific ground tiles/palettes, canopy shade, ambient particles/fog (`weather.ts`), and **biome-unique monsters + mini-bosses** (`BIOME_SPAWN_POOLS`).
- **Live Biome Trio (`Desert`, `Snow`, `Undead` Base Terrain — `52` New PixelLab V3 Pro Sprites Added):**
  - **Sunscorched Desert (`desert`):** Seamless wind-rippled sand & caravan gravel tiles; open **sparse desert expanses** punctuated by **`5–6` lush "islands of richness"** (Acacia oasis groves, Saguaro/agave outcrops, ruin wadis) + subtle breeze sand motes:
    - `10` native families: Acacia trees (`3×`), Saguaro cacti (`3×`), Sandstone boulders (`3×`), dry scrub (`3×`), desert bunchgrass tufts (`3×`), agave/prickly-pear (`3×`), blooming yucca/wildflowers (`3×`), sandstone pebbles (`3×`), sun-bleached beast bones (`3×`), and sandstone obelisk ruins (`3×`).
  - **Frostbound Pass (`snow`):** Seamless highland snow & frosted cobble road tiles with balanced groves + drifting 3D snowflakes:
    - `9` native families: snow-laden pines (`3×`), bare frost-rimed winter birches (`3×`), frosted granite boulders (`3×`), winter bushes (`3×`), frosted sedge tufts (`3×`), alpine heather/frost-berry (`3×`), granite pebbles (`3×`), snow-blanketed fallen logs (`3×`), and frosted highland cairns (`3×`).
  - **Cursed Deadwood (`undead` base terrain):** Calmed `tile-undead-soil` with softer ground mottling, low crypt fog carved by campfires & `2×` Lantern, ~40% standalone `Skeleton` spawn weight, and calm spacing (`~140–175` props/chunk: `1–2` deliberate wayside burial spots instead of random open-woods gravestones/fences; *modular Graveyards, Grave Robbing & Bosses remain shelved for Slice 13*):
    - `9` native families: Deadwood Oaks (`2×`), Withered Crypt Pines (`2×`), Graveyard Undergrowth (`2×`), withered grass tufts (`2×`), corpse-cap/decay mushrooms (`3×`), cracked crypt-slate boulders (`3×`), crooked gravestones (`3×`), scattered crypt bones (`3×`), and broken wrought-iron crypt fences (`2×`).
  - **Anti-repeat biome variety (`prefabs.ts`):** `Desert`, `Snow`, and `Undead` use a per-chunk non-repeating shuffle-bag + spatial clone/family distance guard (`VarietyPicker`) and unstructured scatter (zero row-band stripes or same-sprite streaks in a row).
- **Designed Static Mini-Locations (`authored-stamps.ts` / `prefabs.ts`):**
  - Every biome blends **hand-composed static mini-locations** into procedural terrain (off-road clearings, turnouts, or trail-straddling ruins) with footprint collision protection so procedural trees/rocks never clip into structures.
  - Assemble mini-locations from **separate modular sprites** (e.g., individual walls, pillars, arches, steps, graves, fences, bone piles) registered in `library.json` + `footprints.json` with proper ground-only shadows (`shadows.json`), giving hand-crafted landmarks with reusable sprite budgets.

---

## Confirmed New Forest Biomes *(Implementation Order: Undead Forest First)*

Focus strictly on implementing the confirmed biomes below first (additional brainstormed biome concepts dropped per owner decision). Generate **`2` non-legacy PixelLab V3 Pro static concepts per asset** for owner selection before animating or wiring in game.

### Biome 1 — Sakura Forest
- **Visual palette & flora:**
  - Serene medieval cherry-blossom woodland: varied sakura trees (`168×168` & `256×256` warm blush-pink, ivory-white, and deep-rose canopies with `5`-frame soft breeze loops), mossy dark-bark companion trees, ferns/bamboo thickets, and scattered fallen-petal ground patches.
- **Falling sakura petal particles:**
  - Continuous gentle drift of **falling cherry blossom petals** (1-draw-call pooled particle/quad batch swaying diagonally across the viewport and catching warm sunbeams / night Lantern light).
- **Static mini-locations (modular ruins & shrines):**
  - Built from **separate modular ruin/building sprites** composed into full mini-locations: cracked mossy stone foundation tiles/steps, intact & broken stone pillars, fallen lintels, weathered timber/stone shrine gates, crumbling sanctuary walls, stone lanterns, and overgrown courtyard altars (`#pray-pop` compatible).
- **Unique monsters & mini-bosses `[Proposal]`:** Petal-camouflaged Mantis/Spiders, White Forest Wolves, Shrine Boars, Wandering Ronin Brigands, and *Stone Shrine Guardian* mini-bosses.

### Biome 2 — Blood Forest *(Strictly SFW / Non-Gore)*
- **Visual palette & flora:**
  - Eerie predator woodland with deep oxblood-crimson and rust-red leaf canopies, pale ash-grey or dark gnarled trunks, thorny brambles, and muted russet-ochre undergrowth.
- **Strict SFW / Non-Gore Guardrail:**
  - **Zero gore, viscera, blood pools/splatter, or NSFW content.**
  - Build creepy atmosphere cleanly via **weathered animal carcasses** (dry hides/ribcages), **fallen clothed/armored faceless travelers** (intact bodies matching Botrun's mannequin aesthetic), and **clean fresh/bleached bones, skulls, and antler racks**.
- **Static mini-locations & Beast Boss turf:**
  - Modular **Apex Beast Lairs**, **Abandoned Hunter Camps** (claw-scored trunks, collapsed lean-tos, scattered bones, supply chests), and **Bone-Littered Hollows**.
  - Home biome of the **Blood Forest Beast Boss** alongside aggressive pack hunters, venomous spiders, carrion beasts, and scarred alpha mini-bosses.

### Biome 3 — Undead Forest
- **Visual palette & flora:**
  - Haunted deadwood & dark pine forest with twisted bare branches, crooked iron-and-stone cemetery borders, sunken mossy cobbles, and ash-olive ground tufts.
- **Low dense crypt fog (`weather.ts`):**
  - Thick, **ground-hugging low fog** combining a high-density low-ceiling `WorldFog3DPlugin` preset (cool pale moon-grey / eerie crypt-green tint) with drifting low 3D mist quads/particles — dynamically **carved open by the Bot's `2×`-radius Lantern** and lit campfires.
- **Static mini-locations (modular graveyards & crypts):**
  - Multi-sprite **Roadside Graveyards**, **Sunken Barrows**, and **Ruined Crypt Courtyards** assembled from separate headstones (`A/B/C`), soil grave mounds (intact + dug states), cracked stone sarcophagi, iron fence/gate segments, and **large `2×`-scale (`288×256 px`) ruined mausoleum crypt structures**.
- **Unique monsters & rotating Boss roster:**
  - Standalone `8`-dir **Skeletons** (`./mobs/skeleton.png`, plus future pre-dressed equipped Skeleton variants `[Deferred]`) + undead wildlife (`[Proposal]` Barrow Hounds, Wisp/Crypt Oozes, Bone Spiders) + the **Rotating Undead Boss Roster** (`1` boss rolled per Undead Forest visit).
- **Grave Robbing Mechanic (`#grave-pop` / `.gather-pop`):**
  - Out of combat, intact grave mounds in graveyard mini-locations spawn a prioritized **Grave Robbing gather pop-up** (shovel/grave badge keyed by `(chunkId, localNodeIdx)` so 3-chunk recycling & `Z`-rebase stay safe).
  - Tapping walks the Bot to the grave (`~1.2–1.5s` dig SFX + dirt burst VFX, switching the prop to its **dug/open grave** sprite so each grave can only be robbed once) and rolls a weighted outcome:
    1. **Buried Treasure (`~45–50%`):** Gold pile, `1★–3★` Chest, `Chaos Gem`, `Gold Shots`, antique gear/scraps, or rare HUD Relic / `Grace Feather`.
    2. **Undead Ambush (`~30–35%`):** `1–3` Skeletons or Undead erupt from the grave (`0.5s` soil-burst telegraph + bone-rattle SFX) and engage immediately.
    3. **Cursed Hoard (`~15–20%`):** Yields higher-tier buried treasure **and** spawns `1–3` Undead guardians at once.
  - **`Grave Shovel` utility item *(Slice 13)*:** Rare graveyard/crypt find or Trader tool (like `Woodcutter's Hatchet`) boosting Grave Robbing treasure odds/dig speed while keeping bare-handed digging always available (`[Open]` exact bonus).

### Shelved Undead Forest & Boss HUD Asset Registry (`[Deferred]` for Slice 13 — Owner-Picked `2026-12-17`)
Owner-picked static assets below are shelved in `art-drafts/shelved-bosses-and-undead/` (`manifest.json`), with unpicked candidates deleted (`Skeleton Ivory A` `d1475a42` deleted from PixelLab; `16` 1-dir `<=256px` props finalized into PixelLab Objects library at `0` gen cost). Items marked *(Live in Slice 8)* have been promoted into `game/public/`; do **not** wire the remaining shelved Boss/Graveyard items until Slice 13:
- **`8`-Dir Standalone Default `Skeleton` (`96×96`, Pick `B`, Live in Slice 8):** `character_id` `415ecdec-0223-476a-b018-22f9ab889dbf` (`Skeleton Crypt B`, packed at `game/public/mobs/skeleton.png`).
- **`#boss-hud` Frame (`240×48`, Pick `A`):** `object_id` `6c0b467b-1f8b-4d11-8999-8292fd4141b3` (`source_image_id` `3f070266-f83a-51c6-bbb6-0efbbdf5336b`, horned skull crest + green crypt lantern).
- **`#grave-pop` Shovel Icon (`32×32`, Pick `B`):** `object_id` `69b20551-a733-4478-816c-2373f95def5f` (`source_image_id` `14efe981-9f68-5579-b6b0-407145d2ad4b`).
- **Undead Mobs (`source_image_id`s for `create_character_pro_flash`):**
  - *Barrow Hound (`80×80`, `Both`):* `e60ff350-6c19-5d74-9698-1ab098621a8f` & `3196df7b-7228-513a-a677-99d308bfc2c4`.
  - *Crypt Wisp-Ooze (`48×48`, `Both`):* `5be9c926-8d21-5f2e-bd90-e880e8ddfade` & `4c674a4f-1b21-53ed-bbb5-5002b5bd3065`.
  - *Ossuary Bone-Spider (`64×64`, `Both`):* `22eb6d31-06f8-5b5d-867c-755127166b9e` & `fcdcd67e-c501-569f-b216-cf3f86054f00`.
- **Undead Trees, Flora & Ground Tile *(Live in Slice 8 — copied to `game/public/meadow/woodland/`)*:**
  - *Deadwood Oak (`256×256`, `Both`):* `789ec5c5-c3d6-4a06-a8da-6c0650e74322` & `fe0f6d0d-12bd-4dc5-b795-60918b22253a`.
  - *Withered Crypt Pine (`168×168`, `Both`):* `5570ee14-1904-43a3-b6ff-0a35c6a68271` & `7abf8f76-e80d-4c6d-8173-6b76e101e6b7`.
  - *Graveyard Undergrowth (`48×48`, `Both`):* `1966abdd-2945-418d-8a9d-802b353170ec` & `f6ab1ed9-781e-41a0-9435-a9992bda6c77`.
  - *Crypt Soil Ground Tile (`64×64`, Pick `A`):* `39ff52ee-cad1-4404-8bd1-739ab08b8ef4`.
- **Modular Static Graveyard Mini-Location Kit:**
  - *Stone Headstone & Celtic Cross (`48×56`, `Both`):* `object_id`s `a202a58f-17ed-4ecc-a17c-97ab87e39fbd` & `4aff5a57-14f4-4c7e-8f18-bff64384823b`.
  - *Intact Grave Mound (`64×56`, Pick `B`):* `object_id` `ef5d79f0-12b1-42e6-9369-0ab7f2ccff1e` → *Dug Open Grave (`64×56`, Pick `B`):* `object_id` `17d7dca2-72aa-4c1f-a4b9-d063372be6c7`.
  - *Cracked Knight Sarcophagus (`80×64`, Pick `A`):* `object_id` `493044ac-7a3f-4ffe-b594-7a7754c94909`.
  - *`2×` Ruined Stone Crypts (`288×256`, `Both`, Pro `source_image_id`s + shelved PNGs):* `76fe752b-a1d3-5ab6-b1dd-992c66da3445` & `90b041e2-2a3b-5d54-9727-340002da8a8d`.
  - *Wrought-Iron Cemetery Fence (`96×64`, Pick `B`):* `object_id` `4702c9a5-3747-4da9-8e3a-542824fcf485`.
  - *Crooked Cemetery Gate Arch (`136×108`, Pick `A`):* `object_id` `8a275815-1144-4041-a05c-8eb7e4564b76`.
