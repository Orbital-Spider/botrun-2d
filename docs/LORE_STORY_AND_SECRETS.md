# Botrun 2D — World Lore, Story, Cutscenes & Secrets

Read this file when working on world lore, story progression, the cross-Bot Lore Codex, seamless in-engine 2.5D cutscenes (`cutscene.ts`), off-road wilderness secrets, environmental puzzles (`puzzles.ts`), or secret mini-location stamps.

For Biome & Boss rosters, see [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md). For road streaming, Crossroads, and Survival Arenas, see [WORLD_AND_PVE.md](WORLD_AND_PVE.md). For PixelLab visual prompting and the mandatory `3`-candidate gate, see [PIXELLAB_PROMPTING.md](PIXELLAB_PROMPTING.md).

---

## Secrets: Off-Road Exploration, Puzzles & Secret Mini-Locations (`Slice 15`)

### AFK-Safe Off-Road Wilderness Secrets
- **Rewarding curiosity without breaking auto-run:** The `2×`-wide (`1280px`) chunks hold subtle secrets along the wilderness flanks while keeping the main northbound road 100% safe for AFK auto-running.
- **Readable road-verge visual tells:** Observant players spot faint hints along the shoulder and manually steer off-road to investigate:
  - Mossy stepping stones, faint game trails, broken fence gaps, odd flower rings, half-buried statues, firefly/wisp breadcrumb trails, and `24%`-fade false tree curtains hiding clearings behind dense trunks.
- **Hidden discoveries:** Secret roadside/wilderness fishing ponds, buried caches, forgotten shrines, rare utility pulls (like `Woodcutter's Hatchet` or `Grave Shovel`), and lore tablets.

### Chunk-Local Environmental Puzzles (`puzzles.ts`)
- **Rolling-chunk & mobile safe:** Every puzzle prop is keyed by `(chunkId, localNodeIdx)` (never raw world `Z` or global array index) and interacted with via crisp single-tap `.gather-pop` badges or stepping onto triggers, persisting solved state in `save.ts`.
- **Tactile medieval puzzle archetypes:**
  - *Brazier Sequence:* Light cold braziers in visual/runic order (using Firewood/Kindling or Fire Staff/Lantern proximity) to unseal a warded chest.
  - *Runestone / Statue Alignment:* Tap weathered monoliths or statues to rotate them toward a central altar or beam until they chime into lock.
  - *Shrine Bell Chimes:* Ring hanging sanctuary bells matching a short auditory/visual ripple cue.
  - *Mossy Pressure Plates & Plinth Offerings:* Step onto paired moss tiles or offer a small scavenged item (e.g. Dry Grass, Stone, Coin, or Herb) at a forgotten plinth.
- **Rewards:** Unseals warded `2★–3★` Chests, Chaos Gems, rare Relics/Heirlooms, temporary Shrine Blessings, secret vault doors, or Lore Codex fragments.

### Modular Secret Mini-Locations (`authored-stamps.ts`, `prefabs.ts`)
- **Hand-composed multi-sprite stamps:** Assembled from reusable modular sprites (`library.json` + `footprints.json` + ground-only `shadows.json`) with footprint collision protection so procedural trees never clip into structures (`3`-candidate V3 Pro sprite gate for any new props).
- **Biome-matched secret sanctuaries:**
  - *Grasslands / Meadow / Woodland:* Overgrown Fairy Rings, Forgotten Hermit Camps, Sunken Stone Vaults, and Hidden Pond Clearings.
  - *Undead Forest:* Sealed Ossuary Crypts & Hidden Barrow Reliquaries.
  - *Sakura Forest:* Hidden Blossom Tea-Shrines & Mossy Torii Sanctuaries.
  - *Blood Forest (SFW):* Ancient Hunter Blind & Bleached Bone Hollows.

---

## World Lore, Story Arc & Cross-Bot Lore Codex (`Slice 18`)

### Grounded Medieval-Fantasy Mystery (`[Open]` Central Narrative Arc)
- **Core questions driving the world:**
  - What are the **faceless Bots**, and what ancient oath, curse, or call compels them to march endlessly north?
  - Who built the crumbling shrines, Crossroads waymarkers, barrow crypts, and rare rune-crystal **Magitech** relics scattered along the road?
  - What secrets connect the **Goblin Trader**, wandering oddity NPCs, and the **Biome Bosses** guarding each realm?
- **Show-don't-lecture environmental storytelling:** Deliver lore organically through brief inscribed waystones, camp journals, Boss epithets, Goblin Trader / NPC exchanges, secret mini-location discoveries, and concise item/relic flavor lines — never walls of unskippable text.

### Persistent Cross-Bot Lore Codex (`lore.ts`, `save.ts`)
- **Meta-persistence across permadeath:** Discovered lore tablets, Boss defeats, Biome entries, and solved Secret Mini-Locations permanently unlock entries in the **Lore Codex** (accessible from the `Slice 9` Main Menu and `MENU`), so even when a Bot falls at `0 Grace`, the player's knowledge of Botrun's world keeps growing.

---

## Seamless In-Engine 2.5D Cutscenes (`Slice 18`, `cutscene.ts`)

### Zero-Loading-Screen Live Choreography
- **In-world staging:** Cutscenes play directly inside the live 3D Babylon scene with **zero loading screen or scene reload** — hiding gameplay HUD, sliding subtle letterbox bars in, smoothly panning/zooming the 45° ortho camera, choreographing actors/poses, shifting campfire/fog/weather lighting, and firing bespoke Web Audio stingers.
- **Mobile-friendly controls:** Every cutscene supports instant **Tap / Hold to Skip** (with an `[Open]` option to auto-skip previously seen Boss intros on repeat runs).

### Key Story & Milestone Cutscene Beats
1. **First Awakening:** Brief atmospheric opening bridging smoothly out of the `Slice 9` Seamless In-World Main Menu as a newly awakened boxer-clad Bot rises and faces the northbound road.
2. **Boss Intros & Defeats:** Smooth camera glide onto the entering Boss (`≥ 2×64px`), signature entrance roar/VFX, and Boss title banner right before `#boss-hud` locks in; dramatic defeat beat before auto-run resumes.
3. **Biome Thresholds & Story Milestones:** Short arrival beats when crossing into major new biomes (`Undead`, `Sakura`, `Blood`, `Desert`, `Snow`) or uncovering key road milestones.
4. **Secret Sanctum Unlocks & Pixel Vignettes:** Quick camera pan showing a puzzle unsealing a hidden vault/door, plus optional framed V3 Pro pixel-art story vignette panels (`3`-candidate sprite gate) for major narrative reveals.
