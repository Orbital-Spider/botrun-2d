# Botrun 2D — PixelLab Prompting & Asset Recipe Guide

Read this file **before writing any PixelLab prompt** or calling PixelLab MCP/API generation tools. For visual references, animation budgets, and map scenery layout rules, also see [ART_AND_PIXELLAB.md](ART_AND_PIXELLAB.md). Keep under `32 KB` / `500 lines` (`< 500 chars/line`).

## 1. Core Prompt Formula

The object APIs have no documented default outline colour. Guide objects with prompt words or style references. Pro Flash can copy outlines from a style image. For production assets, build prompts in this order:

1. **Dimensions prefix *(for objects/icons)*:** e.g., `32x32px`, `64x64px`, `256x256px`.
2. **Concrete subject & physical materials:** What it physically is (`stitched leather boots`, `splintered oak club`, `dark wood and warm brass repeating hand-cannon`).
3. **Warm main color:** Describe the dominant hue explicitly as **warm** (e.g., grass = `a dark-ish warm green`, stone = `warm grey`, iron = `warm dark steel`).
4. **Mandatory Botrun style tail (anti-black-outline & soft contrast):**
   - *Environment / outdoor scenery:* `selective outline or no outline, no black outline, soft natural contrast. Semi-realism. Summer time. Slightly desaturated colors. Warm lighting.` *(adjust season only for Snow/Desert biomes)*
   - *Items, icons, weapons, gear, fishes, baits, crates, UI:* `selective outline or no outline, no black outline, soft natural contrast. Semi-realism. Slightly desaturated colors. Warm lighting.` *(omit `Summer time`)*
   - Always avoid heavy black outlines, stark sticker borders, high contrast, or oversaturated/neon hues.
5. **View / grounding modifiers where needed:** `no ground under tree`, `no outline, low detail` (fallen logs), `low top-down view`, `no face` (humanoids/NPCs).

---

### [Experiment] HD human base

- Keep the initial text short and literal. Use an idle stance and omit extra limb placement instructions. Leave the style reference empty for the first comparison.
- `[Open]` Outline thickness. Leave colour and width out of the first prompt and use the V3 outline setting. Compare line weights on the same silhouette at gameplay scale before requesting a particular thickness.
- The owner reported good results with *Slightly desaturated colors.* Keep it alongside warm lighting across HD trials.
- V3 website (owner screenshot and report, 2026-12-22). Outline choices are `Default`, `Black outline`, `Single color outline`, `Selective outline` and `Lineless`. The owner sees Low and High for detail. Keep API defaults separate from website labels.
- Base prompt for this trial only: *Fit adult human male. Light warm skin. Bald, smooth featureless mannequin head. Wearing only cream cloth boxers. Barefoot. Idle stance. Realistic. Slightly desaturated colors. Warm lighting.*
- `[Proposal]` Semi-realistic linen shorts trial: *Adult man with a smooth, bald, featureless mannequin head. Natural adult proportions. Light warm skin. Barefoot, wearing only beige linen shorts. Relaxed standing pose. Semi-realism. Slightly desaturated colors. Warm lighting.* Use Low detail in V3. If the muscles look too defined, try adding *Soft muscle definition.*
- `[Proposal]` Use V3 from text, 256 × 256, low top-down, eight directions. Start with `Black outline` and Low detail. Leave paperdoll off. Change only “Realistic” to “Painterly realism” for the second version.
- `[Proposal]` If the preferred result is too plain, test High with the same wording. Compare Pro Flash separately with no style reference.

## 2. Physical Medieval Materials Over RPG / Tech Buzzwords

- **Never rely on abstract game or sci-fi buzzwords** like `"magitech"`, `"magic tech"`, `"cyber"`, `"tier 3"`, `"epic"`, or `"legendary"`. Words like `"tech"` or `"gun"` alone push PixelLab toward modern plastic tactical rifles and neon sci-fi.
- **Translate magical or Magitech devices into medieval workshop materials + a visible magic core:**
  - *Bad:* `32x32px magitech uzi energy gun.`
  - *Good (`Energy Repeater`):* `32x32px compact dark wood and warm brass repeating hand-cannon with iron bands and a glowing cyan rune crystal core. Semi-realism. Slightly desaturated colors. Warm lighting.`
  - *Good (`Auto Cannon`):* `32x32px heavy hammered bronze multi-barrel rotary hand-cannon bound in dark iron with a warm amber glowing rune core. Semi-realism. Slightly desaturated colors. Warm lighting.`
  - *Good (`Energy Accelerator`):* `32x32px ornate dark wood and warm bronze arcane staff-rifle focusing a glowing cyan crystal prism at the muzzle. Semi-realism. Slightly desaturated colors. Warm lighting.`

---

## 3. Star Progression (`0★–3★`) Visual Language

Every upgradeable armor piece or weapon should read its star tier on both its `32×32` inventory icon and its worn/socketed sprite:

| Tier | Coverage & Craftsmanship | Prompt Cues |
| :--- | :--- | :--- |
| **`0★`** | Rough, improvised, partial cover | `frayed`, `simple wraps`, `rough splintered wood`, `crude twine binding` *(for `0★` Leather use warm medium saddle-brown, avoiding pale skin-beige and dark `3★` umber)* |
| **`1★`** | Full basic cover, clean construction | `clean stitched cloth/leather`, `iron-tipped`, `solid wooden haft` |
| **`2★`** | Thick reinforced full cover | `thick layered`, `reinforced straps`, `forged iron bands` |
| **`3★`** | Thick padded / master-fitted full cover | `thick quilted/padded`, `fitted bronze or steel trim`, `fine craftsmanship` *(stays true to base material)* |

- **Quota-saving recolors:** When PixelLab credits are tight, generate the `2★` clean base sprite first and derive `0★/1★/3★` icon or workbench variants via palette recolor + trim tweaks where silhouettes allow (proven on `0★–3★` arrows).

---

## 4. Per-Asset Tool & Canvas Checklist

- **Mandatory Owner Selection Gate (ALL Sprites):** Never animate (`animate_*`, `dress_animation`) or ship a new sprite before owner pick:
  - *New world/loot sprites & water tilesets (ores/veins, tools, weapons, biome tiles/props, water Wang tilesets, creatures):* generate **`3` static candidates** first in a Botrun-standard `generative_ui` picker (**Multi-Pick + `Use All`**, **`Redo All` + per-variant Redo**, **Comment bar**, **Actual Intended Terrain Backdrop**, **Panoramas & Vignettes tab** + **Separated Sprites tab**, and **Copy Picks Summary**).
  - *Worn armor equipment (`character_equipment` `make_item`):* generate **`2` clearly distinct structural variants (`A` & `B`)** (different silhouettes/construction, never near-duplicate adjective rewrites) and display **`Front` (`south`), `Diagonal` (`south-east`), `Side` (`east`), and `Back` (`north`)** views for owner pick before `dress_animation` (`2` distinct icon views `A`/`B` for approved armor `32×32` icons).
- **V3 Pro Models Only for Icons & Items (NEVER V1 `pixflux` / `create_map_object`):** Generate `32×32` icons and `160×32` horizontal sprites with **`create_image_pro_flash`** (or **`create_image_pro`** for `>256px` surfaces like `320×88` workbenches; V1 produces noisy pixels at `32×32`).
  - Anchor style with a warm, desaturated, selective-outline Botrun sprite (e.g. `prop-desert-supplies-a.png` for `>= 48px` props, or a lossless `32×32` crop for `32×32` icons) using `style_options: { color_palette: false, detail: true, outline: true, shading: true }` and **short 15–28 word prompts** forbidding black outlines and high saturation.
- **Inventory & HUD Icons (`32×32`):** `create_image_pro_flash`, `32×32`, `no_background: true`, rendered `1:1` in UI slots (zero fractional scaling).
- **Workbench Craft Sprites (`game/public/craft/`):** Darker improvised hardwood `workbench.png` (`320×86`) paired with lighter classic-wood-shaft, white-fletched horizontal arrows (`160×32` via `create_image_pro_flash` cropped to `160×20`, simple semi-real tips left-to-right: fletching → shaft → tip).
- **Weapons & Shields *(Hand-Socket Sprites — NEVER `character_equipment`)*:** Standalone `32×32` (or `48×48` for oversized 2H blades/mauls/staffs) sprites stamped onto per-frame hand sockets in `ActorSheet.compose()`.
- **Worn Human Armor (`character_equipment`):** Target `e4c8a309-ec5d-464e-a370-4436361e1f7d` (`64px` figure on `96×96` cell, `8` dirs, `low top-down`, `lineless`, `low detail`, `flat shaded`; `chest/gloves/pants/boots` → `top/hands/bottoms/shoes`). Generate **`2` structurally distinct `make_item` (`6`-gen) variants (`A`/`B`)** and show **`Front`, `Diagonal` (`SE`), `Side`, and `Back` (`S/SE/E/N`)** views before `3`-clip `dress_animation` (`24` gens/clip).
- **Creatures & NPCs (`create_character`):** `low top-down`, `48–80px` canvas; `8 directions` for humanoids, big beasts, and Goblin Trader; `4 directions` for small critters (e.g., `48×48` Chicken). Always add `no face` on humanoids.
- **Environment Props & Directional Objects:**
  - *1-dir props (`top-down`, transparent):* coins `16`, logs/twigs/bushes `32`, grass `48`, rocks `64`, trees `168` or `256` (`no ground under tree`).
  - *8-dir props (`low top-down`):* fences (`136×136`), barricades, spinning loot chests & material packs.
  - *5-frame ambient breeze loops:* `Only the outer leaf or blade tips stir slightly in a soft breeze. Roots fixed. Locked camera. Preserve shape, colors and size.`

---

## 5. Sound Effects (`create_sound_effect`)

- **Physical acoustic prompts:** Describe real medieval materials and action transients (e.g., *"crisp resonant steel sword parry deflection ring, short metallic spark"*, *"heavy iron-tipped polearm cleaving impact"*, *"tight wooden bowstring release twang"*, *"stitched leather loot pouch cinch and coin clink"*) — avoid vague words like *"cool RPG skill sound"*.
- **Clean single transients & multi-sample variety:** Request **one isolated one-shot event** with minimal silence padding and short natural decay (`0.2–0.8s` for combat hits/swings/footsteps; `0.8–1.8s` for parries, counters, chests, and chimes) so rapid horde hits stay crisp, and generate **`2–4` distinct variations** for high-frequency actions instead of relying on pitch-shifting a single WAV.
