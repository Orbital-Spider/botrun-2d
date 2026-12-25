# Botrun 2D — Inventory, Trader & Gameplay HUD

Read this file when working on the Seamless In-World Main Menu, `game/experiment/inventory.ts`, `game/experiment/hud.ts`, `game/index.html` UI layout, tooltips, the HUD editor, toasts, or lower-HUD action slots.

## Landscape phone layout and movement

- Lobby Settings and the in-run Menu remember View (Portrait or Landscape), Move (Tap or Analog), Camera, Loot Pickup, Fog, Weather, SP Picker, and Audio Mute across sessions. New players start in Landscape with 3D Cam 2 and Analog joystick.
- Landscape fills a wide viewport and uses the existing 3D camera. Entering it from Classic selects Cam 2. On phones the view toggle requests native orientation where available. Otherwise a dismissible cue asks the player to rotate.
- Landscape Play supports both `AUTO` (auto-run, auto-fight, and auto-loot) and `CHILL` (manual movement with live combat, regen, gathering, and fishing) via the `AUTO`/`CHILL` toggle. Tap sets a destination. Analog spawns a dynamic Unity-style stick wherever you touch on the left side of the screen in Landscape — or anywhere on the canvas (left or right) in Portrait (with dead zone, camera-relative direction, and speed proportional to deflection); releasing hides and stops steering, and ground taps do not move the Bot.
- Basic attacks trigger against enemies in weapon range, and tapping `W1`/`W2` in `AUTO` or `CHILL` targets the nearest enemy visible in the 3D viewport and runs into range to cast the weapon ability (steering with the stick or tapping ground cancels pursuit). Tapping an enemy gives it priority. The 3D picker uses projected bodies with a minimum 44 CSS px touch region. Direct hits take priority over padding, then the frontmost overlapping body wins.
- Upper left shows `LEVEL` with a vertical 10-part `EXP` bar, two-line location and distance to its right, and a 2-column buff/debuff grid underneath. HP/EP bars and Bot name are omitted from the HUD; a blue EP bar renders directly under the Bot's in-world HP bar instead.
- Upper right holds FPS, `AUTO`/`CHILL`, `PAUSE`, `SOUND`, and `MENU` horizontally. Separated vertically below sit square `Food` and `Drink` camp slots, with up to 3 persistent taller camp buttons (`Equip/Trade`, `Work bench`, `Light Fire/Cook` — `Cook` hides when there is no raw food to cook) directly underneath so you can switch panels directly; Heirloom `Stash` is disabled in landscape.
- Bottom left holds square `Bag` with `Gold` directly above and the circular `Lantern` toggle to its right. Bottom center places `W1`/`W2` ability bars side-by-side with loot/toast pills centered above them.
- Bottom right uses a circular thumb-arc cluster (`DS` with `Grace` above, `Flask`, `W1`, `GS`, `W2`) plus a shared slot left of `W2` for both Parry `COUNTER!` and Fishing `TAP!`. Empty/unowned HUD slots (`W1`/`W2` and their bars when no ability is equipped, `Gold Shots` at `0`, locked `Flask`, locked `Divine Rescue`, `Grace` counter when `0`, unowned `Lantern`, and empty `Food`/`Drink` slots) stay hidden in landscape until acquired/equipped.
- Opening Bag in landscape always shows `Equipment` (left: Bot preview centered between nameplate and 4 main stat sprites with colored values underneath, stacked live HP/EP bars where HP uses HUD-style vertical strip dividers and EP is ungraded, and 6 combat sub-stats below) and `Bag` (right, sized to fit an extra bottom row of slots), while blocking equip mutations outside camp.
- In landscape Inventory, `Mark Sell` docks flush above the `Equip`/`Trade` campsite button whenever Inventory is open at camp or near the Trader (grouped so moving `Equip`/`Trade` moves `Mark Sell` with it); near the Trader, the yellow `Sell Area` overlays the bottom of the Bag grid without removing a row and `Shop` rolls up above it (`3×3` grid); Chaos Enchant centers above all HUD with square `1:1` slots.
- Players can drag each campsite button independently (`Equip`/`Trade` grouped with `Mark Sell`, `Craft`, `Light Fire`/`Cook`, `Stash` — anchored absolutely in landscape so showing/hiding `Cook`/`Light Fire`/`Craft` never shifts sibling buttons) plus Inventory, Stats Sheet, each Workbench view/minigame independently, and all camp/gather/Enchant popups directly (no Dev/Edit mode required) with per-orientation saved positions and double-tap reset.
- Each Workbench picker, recipe card, and minigame window resizes independently from the bottom-right corner with responsive reflow; in local/phone dev preview, `MENU → Publish Phone Defaults` publishes current Landscape dragged positions/sizes (`landscape-win-defaults.json`), live 3D `Cam 1`/`Cam 2` settings (`cam-presets.json`), and Render Resolution (`app-defaults.json`) together in one tap.
- Stats Sheet scales uniformly (~20% larger icons/text, compact card width, no vertical colored accent lines) spanning nearly from screen top to bottom with clean edge margin and showing only the 2×2 colored stat cards; Workbench `CRAFT`/`REFINE` home opens frameless at lower-center, recipe/work views dock left-center, and minigames/arenas (`Chop`, `Cook`, `Fire`, `Mine`, `Pray`, `Fish`, `Forge`) center on screen; level-up SP chooser centers horizontally slightly below vertical center.
- Landscape has its own saved HUD layout and Original baseline. The title screen omits the `#mm-sub` subtitle pill in both Portrait and Landscape; in Landscape it centers the logo and `START RUN`/`CONTINUE` + `New Bot`/`Settings` dock over full-width top/bottom black transparent gradients, shows a lower-left joystick hint for new Bots, hides campsite buttons while keeping gather icons and joystick steering active, and smoothly glides/fades out (`~0.34s`).
- Walking north past the starter signpost auto-starts/continues from the title screen; starting a new Bot via `START RUN` stays in Camp Rest Mode inside Starter Haven for manual exploration, then leaves camp and engages `AUTO` mode right after passing the starter signpost (unless `CHILL` is toggled).
- [Open] Check thumb reach, crowded target selection and physical rotation on the owner's phone.

## Phone UI editor - Phases 1-5

- During a run in either mode on a development preview, choose Menu → Edit UI. Freeze the game and restore its previous pause state on exit.
- Drag HUD elements with one finger. Keep Menu accessible and the lower character frame together. Move the toolbar by its dotted grip. Undo reverses the last move and X discards the session.
- Original previews the protected starting layout. Undo reverses the preview. Save & resume persists the current positions without reloading. The editor must never overwrite or delete the original.
- Pair each phone browser once using the six-digit code in the PC's Preview on phone terminal. Pairing lasts up to a year across reloads and server restarts on the same host. Clearing cookies or changing host requires pairing again.
- Tap an element and choose Adjust to nudge by 1 px, rotate by preset or degree, or reset that element. Resize exposes a proportional corner and independent side handles. Scaling is about the center. Done returns to dragging.
- Snap aligns edges and centers with temporary pink guides. Fine nudging bypasses snapping. Undo and Redo step through completed gestures.
- Pinch to zoom up to 6x and pan with two fingers. Fit restores 1x. Grid shows 8 px intervals below 3x and individual pixels at higher zoom. Preview hides controls until the next tap.
- Tap empty space and choose Tools for global controls including Original layout.
- Color-code editor actions consistently. Keep text and icons visible alongside the colors. Use green for Save, red for Delete, cyan for resizing, blue for nudges, violet for rotation and amber for resets. Filled Snap and Grid buttons indicate enabled settings.
- Open Inventory, Equip or the desired Crafting or Refining screen before Menu → Edit UI. Adjust → Move window moves the visible panel as a unit. Done returns to individual controls. Tools → Reset window only clears its translation.
- Edit gear slots individually, plus name, preview, stats, sell controls and filter strip. The scrolling bag stays a single five-column grid. Adjust → Slot gap changes spacing from 0 to 8 px and refits square cells.
- Craft and Refine share controls such as the recipe grid, materials and action button. Repeated entries move together. Close and Back remain available.
- Adjust → Delete hides a control and disables its input while preserving the original layout space and game state. Undo immediately or tap empty space → Tools → Restore for that element, even after saving. Whole windows and Menu are protected.
- Tap Select, then tap individual items to add or remove them. Clear empties the selection. Drag a member to move the set. Resize scales items and spacing together using the outer handles.
- Arrange groups or ungroups items, locks, deletes, rotates, aligns edges or centers and spaces three or more items evenly. Match width, height or scale uses the first selected item as reference. Saved groups select together in normal mode.
- With no selection, open Tools to draw a black translucent rectangle or circle. Tap for a default size or drag to draw. Adjust the fill, opacity, border and corner radius, duplicate shapes or change their order behind controls. Layers gives access to covered and locked items.
- For one element use Adjust → Comment. For multiple elements tap Comment beside Resize. Tools → + Pin attaches a note to a screen location. Tools → Comments lists open and resolved requests across screens. Show highlights current targets or the original pin when targets are gone.
- Save persists notes with the layout. Undo, Redo and discard include comment changes. Original layout keeps comments. Resolve keeps a note in history until deleted and Reopen returns it to the open list.
- When asked to process UI comments, read open requests in `game/experiment/data/hud-layout.json`, use the recorded screen, target IDs and relative point, and mark only completed requests resolved. Leave unclear requests open. Saving alone never calls an AI service.
- [Deferred] Live two-device editing.

---

## Seamless In-World Main Menu (`Slice 9`)

- **Live interactive 3D Main Menu Lobby (zero double-load):** Cold app boot runs `#loading-screen` once (`#loading-bar` aligned to `#hud-lower` / `.mm-dock`) and crossfades into `#main-menu` (`#mm-logo` `min(88%, 358px)`); both share the same concave arced top/bottom black fog caps (top arching upward under logo & draping top corners; bottom arching downward over dock/bar & draping bottom corners, keeping middle sides clear).
  - **Chaos Gem `START RUN` / `CONTINUE` button:** Uses confirmed **`Concept B`** (`./hud/mm-run-btn.png`) with a 12-vertex crystal-clipped 30Hz `AbyssalVortex` shader + glint sweep (purple gem face only) and bold white Botrun-logo serif title (`"START RUN"` or `"CONTINUE"`, zero subtext).
  - **New Bot (`START RUN`):** Spawns in the **Runner's Hub** (`game/experiment/data/starter-haven.json`, editable live on PC via `?editor=haven`) where the road **dead-ends at the hub** (no road coming from the bottom).
  - **Saved Bot (`CONTINUE`):** Shows the continuous incoming road from the bottom of the screen to signify an ongoing journey.
- **Playable Lobby:** While `#main-menu` is up, the player can freely tap-to-walk around the Lobby Camp, pray at the Shrine, gather/chop/mine, open chests, equip/combine/enchant, cook, craft, and use the `2`-slot Heirloom Stash (**`Variant B` Carved Stone & Bronze Strongbox**, `./hud/heirloom-stash.png`) directly through Lobby `#camp-actions`; unprovoked road mobs stay passive and campfire burn/long buffs pause.
- **Two ways to start (zero loading screen):** Either **tapping `START RUN` / `CONTINUE`** or **walking north along the road** smoothly glides & fades the header/logo upward and the bottom dock downward (`~0.58s`), eases the camera (`menuCamBlend` `1 → 0`), slides HUD in (`0.12s` offset), and starts the run in stride.
- **Streamlined HUD-aligned dock:** `.mm-dock` holds the Chaos Gem `START RUN` / `CONTINUE` button above one narrower centered side-by-side row (`New Bot` + `Settings` in beveled bronze/iron trim; `Inventory` & `Stash` bottom buttons removed; PC Dev settings include 1-click `Haven Builder`; `#camp-actions` & popups dock `8px` above `.mm-dock` via `--hud-bottom`).

---

## Left-Docked Portrait Inventory (`game/experiment/inventory.ts`)

### Layout & Non-Pausing Behavior
- Docks left (`min(304px, calc(100% - 76px))` wide down to `#hud-lower`) in `70%` black (`rgba(0, 0, 0, 0.7)`).
- Keeps the right meadow, lower HUD, and auto-run/combat live while open. The gameplay HUD must retain its original screen position when inventory or camp popups open/close; never include camp actions in the HUD layout.
- Renders **on top of `#top-left`** distance/FPS/buffs (`#top-left` sits behind open Inventory/Equipment UI).
- Bottom-right HUD Bag button switches to `CLOSE ×`; tapping the open right meadow also closes Inventory.

### Camp Paperdoll vs Run Bag-Only
- **At Camp (`Play` mode, or anytime in `Dev`):** Top area displays an **opaque** `[Left equip col 42px]` – `[Center panel: Bot Lv. N + live animated 2×64 WebGL2 Bot mirror + color-coded 2×2 PWR/SPD/ENR/LCK grid]` – `[Right equip col 42px]`:
  - The character preview (`hero-preview.ts`, `184×148` art px → `368×296` CSS px at `2×` inside a `152×152` layout stage with `pointer-events: none`) mirrors the live in-game Bot (all 8 directions, idle/run/attack/bow/flight poses, flapping 3D wings, Verlet capes, 3D weapons) with real GLSL `+1..+3` enchanted shaders and unclipped wing tips extending freely over equip slots.
  - Unspent SP spends exclusively via the HUD `#lvl-box` picker, never inside Inventory.
- **Outside Camp (`Play` mode):** Shows **Bag only**.

### Folder Tabs, `200`-Slot Grid & Auto-Sort
- `4` tall (`42px`) connected folder tabs (`All`, `Armor`, `Weapons`, `Misc`; active tab merges into grid background; green dots flag combinables).
- Below tabs: a **virtualized** `5-column` `1:1` square `200`-slot scrollable grid (`<= 45` pooled DOM cells recycled on scroll, single delegated pointer handler, dirty-checked `2×64` paperdoll, pure-math `30Hz` `vfxCanvas`, zero infinite CSS box-shadow/spark DOM loops) with at least `15` slots even when empty. On short screens, the gear panel and bag can scroll independently so Sell and the message gap still fit.
- **Auto-sort order:** Relics/Grace → Chests → Weapons *(+ Arrows in `Weapons` tab)* → Armor → Food/Drinks → Firewood/Kindling → Other Loot.
- **Stacking & UIDs:** Non-equipment stacks by ID (`×N` badge; tap uses/opens `1`; drag-to-sell sells full stack); gear stays `1`-per-slot at native `32×32` with immutable slot `uid`s.
- **Full-bag (`200/200`) overflow:** Excess chest rewards, crafted arrows, cooked food, and unequipped `W2` off-hands spill onto the ground at the Bot's feet (`1.5s` pickup-settle guard); uncollectable ground items are skipped by auto-loot (`"Bag is full"` walk-over toast) so `Play` auto-run never stalls.

### Slot Borders, Value Tiers & Consumable Gradients
- Regular gear uses neutral dark borders (`#5e5344`).
- Glowing slot outlines are reserved for HUD Relics, Grace, unopened Chests/Loot Bags, and green combinables. Craftsmanship owns metallic quality frames and glints; enchantment glows and animated tier patterns follow the item sprite alpha, not the slot border. See [ART_AND_PIXELLAB.md](ART_AND_PIXELLAB.md).
- **At-a-glance Gold Value & 4-Tier Visual Rarity (Fishes & Crafting/Refining Materials):** All Fishes and Crafting/Refining Materials display a top-left `${sellPrice}G` pill (`.inv-val-tag`, hidden when marked for sale) and 4-tier value borders/inner glow (`val-t0` `≤2G`, `val-t1` `3–5G`, `val-t2` `6–14G`, `val-t3` `≥15G`, plus `bagVfx` golden sparkle on `≥30G` trophy/charm jackpots).
- **Distinct Fish Role & Lantern Slot Backgrounds:**
  - **Teal-Gold (`PRIZE`, `.prize-slot`)** — Sell-Only Prize Trophy Fishes
  - **Emerald-Jade (`CHARM`, `.charm-slot`)** — Hand-Held Lucky Charm Fishes (visible in both `Weapons` & `Misc` tabs)
  - **Steel-Cyan (`REFINE`, `.mat-fish-slot`)** — Refine-Only Material Fishes
  - **Lantern (`ON` / `OFF` tag)** — Lit warm glow vs dimmed `.lantern-off` state; tap in Bag to toggle manually
- Consumables keep neutral `#5e5344` borders with **bright soft interior gradients by type**:
  - **Emerald Green** — Cooked HP Food
  - **Warm Amber-Red** — Raw Uncooked Food & Cookable Fishes (`RAW`)
  - **Mana Sky-Blue** — EP Drinks (`Fresh Milk`)
  - **Arcane Purple** — `10m` Consumable Buffs & Instant Buff Fishes (`BUFF`)

### Gestures, Combine & Inspect
- **Scroll vs drag:** Vertical swipe scrolls the grid; horizontal drag grabs an item to **drag-to-drop** onto the right meadow (with a `10m` / `600s` pickup-ignore guard so intentional drops stay left alone) or drag to sell.
- **Hold-to-inspect:** Holding any item (Bag, Equipped, Shop) opens an upper-viewport (above-thumb) RPG info card (stats, stars, skill, effects, gold value).
- **Tap-to-combine (`0★–3★`):** All armor, bows, and **all 7 melee weapon lines** (`0★–3★` chains) highlight **every** full `3×` group (`3, 6, 9…`) in green with floating sparkles — tapping any piece combines immediately with forge VFX + escalating chime SFX.
- **Equipped-Only Chaos Gem Enchanting Modal:**
  - Shows **equipped gear only** in a fixed `5×2` mobile grid (`W1, W2, Head, Wings, Back` / `Shoulders, Chest, Hands, Pants, Boots`; zero horizontal scrollbar; Bag inspect cards omit `Enchant`).
  - Displays only essential info (icon, `+cur → +next` badge, concise stat gains, 1-line `% Success` + fail-risk bar, tall `50px` `ENCHANT +N` CTA) bottom-aligned flush with the Inventory's bottom edge above `#hud-lower` (zero HUD overlap, opaque dark backdrop with no `backdrop-filter`).

### Goblin Trader Shop, Sell Area & `Mark Sell` Auto-Sell
- Shop & Sell Area sit **below the inventory** and unlock near the Goblin Trader (`Trade` opens Inventory):
  - Drag items down to the yellow **Sell Area**, or **tap / drag UP** on the Sell Area to roll up the `3×2` **Shop drawer** (tap again or drag DOWN to close) rolling `52/30/14/4%` `0★–3★` gear (+ `LCK`), `10G` `REFRESH`, plus **`UPGRADE`** (Flask & Lantern) upgrades.
  - Opening or dragging the Shop never hides the `Mark Sell` bar (dims in-place only) and never resizes the Bag grid, keeping the Shop & Inventory rock-steady with zero jitter.
- **Static Inventory chests & `Mark Sell` `[Experiment]`:** Chests, Loot Bags, and Fishing Crates render static front-facing (`south`) sprites in Inventory/Shop without spinning. `Mark Sell` tags items while running (protecting unopened containers, Grace, and un-unlocked Relics) and **auto-sells** near the Trader.
- **Inventory Hero Mirror (`hero-preview.ts`):** Locked strictly to direct **front view (`South`)** in a calm **idle** pose (never mirrors in-world walk, attack, bow-aim, or combat flash animations — only live gear/enchants & HP/EP bars update) with wing-levitation framing compensation, rendered on a HiDPI MSAA WebGL2 canvas (`gl.NEAREST` pixel-crisp hero body + `gl.LINEAR` `2×` EPX & soft AA silhouette rim on Wings, Capes & Weapons).
- **Narrower `2.5×` Ore Mining UI (`#mine-pop`):** Compact `236px`-wide vertical layout (`224×244` stage, top status pill) framing a `256px` enlarged ore rock, oversized glowing fracture seams, shockwave/spark tap VFX & `22px` outlined strike tags.
- **Centered Stardew Fishing UI (`#fish-reel-box` & `#fish-tap-btn`):** No waiting UI box (pixel bobber & golden `"!"` bite appear in-world on the pond); on bite/reel, a `62×62` glowing round **`TAP!`** button mounts at the `#parry-qte-btn` slot with the centered **`346px` (`1.5×`-taller)** Catch Bar above it and a wide tap-anywhere hit zone.
  - During reeling, the column shows only generic simple fish/crate silhouettes (hiding species & crate tier until landed), and the bonus chest icon disappears once locked.

---

## Gameplay HUD (`BR_gameplay_UI_5_Concept.png` Proportions)

### Upper-Left (`#top-left`), Top-Center Boss Bar (`#boss-hud`) & Long-Press MMO Tooltips (`.rpg-tip`)
- Displays `Distance · Biome`, FPS, and active buff/debuff icons with duration bars + countdowns (`10m`..`1s`).
- **Top-Center Boss Health Bar (`#boss-hud`):** Active Boss fights mount an ornamental pixel-art Boss HP bar with subtly animated accessories at top-center, clearing `#top-left` and upper-right controls (full spec in [BIOMES_AND_BOSSES.md](BIOMES_AND_BOSSES.md)).
- **Long-pressing** any active buff **or any lower-HUD skill/feature** (`Gold Shots`, `Food`, `Drink`, `Golden Potion`, `W1`, `W2`, `Divine Rescue`, `Grace`, `Gold`, `Level` — even while locked/disabled, without triggering clicks) opens a structured, color-coded MMO tooltip: header/status badge → stat/cost/CD/range chips → effect → footer.

### Upper-Right Stack
- `MENU` includes Main Menu, Play/Dev mode, [camera switching and the player tuner](CAMERA_3D.md), Loot, SP Picker, resolution, Full screen, Time, Fog, Weather and Audio.
- Dev tools include Seed, Biome, integer Zoom, creature scaling for All or Mobs with a pinnable tuner, Load All Test Gear, Horde Test and Bullet Wave (600).
- `[Experiment]` In Dev mode, MENU → Bot variants opens a touch panel for the [four human trials](CAMERA_3D.md#experiment-separate-art-direction). Tap a canvas size to switch models. Auto follows movement, or choose one of eight facings. Use −/+ for 50–200% in 10% steps and tap the percentage for 100%. Exit or Play restores the equipped Bot.
- `SOUND / MUTED` toggle.
- `PAUSE / PLAY` (`P`, ducks audio to `15%`).
- `AUTO / CHILL` (`#autorun-btn`): pauses northbound road auto-run so players can chill, explore, fish, or gather in the wilds while combat, regen, and world time stay live (`"Chill"` buff chip).

### Lower HUD — 7-Button Action Row (Left → Right)
1. **Gold Shots** *(stackable consumable; `×N` badge)* — Soulshot toggle for **`2×` damage** (melee, bow & skills) with ground aura + hit starburst VFX/SFX (no character body gold tint). Spends **`1` Gold Shot per hit** (bought `×5` for `20G` at Trader or looted in `1–4` stacks; auto-pausing tutorial on first acquisition; auto-off at `0`).
2. **Food Slot** & **3. Drink Slot** — WoW-style square auto-slots loading best food (`3.0s` channeled eat → `3.0s` HP/EP `Food Regen` + `3★` `Well Fed`) and highest-EP drink (`★` + `×N`). **Hidden outside Camp** and usable **at Camp only**.
4. **Golden Potion** *(artifact-unlocked)* — cyan-elixir emergency flask restoring flat HP & EP (`+185/+35` base up to `+775/+150`) for a **steep flat Gold use-cost** (`25G` base down to a **`14G` minimum floor**). Goblin Trader (`FLASK` tab) sells separate **Restore Amount** (`35/75/145/260G`) and **Sip Gold Cost** (`45/95/180G`) upgrades.
5. **Weapon Special 1 (`W1`)** & **6. Weapon Special 2 (`W2`)** — larger center-right circles (`Piercing Shot` + `Shot` when using a bow), paired below with **two dedicated per-ability bars**:
   - **Top Bar:** `W1` cast/cooldown/EP bar + `W1` ability name.
   - **Bottom Bar:** `W2` cast/cooldown/EP bar + `W2` ability name (dimmed/blank when empty).
7. **Divine Rescue / Rescue Strike** *(artifact-unlocked)* — Castle Fight panic starburst: spends **`1 Grace` per cast** to wipe all on-screen PvE enemies while leaving loot intact (**no per-stretch cap** — castable anytime `Grace ≥ 1`, even with `0` enemies on screen).

### Resource Strip & Bottom Character Bar
- **Resource strip:**
  - Left: Gold coin + **centered** gold count in a steady-width (`min-width: 86px`) background pill so neighbors never shift when Food/Drink hide or show.
  - Center: Dual `W1`/`W2` ability cast/name bars.
  - Right: Grace feather + count.
- **Level badge (`#lvl-box`, bottom-left):**
  - Toggles a fixed-geometry **vertical 4-stat column** (docked **Right** or **Left** via `MENU → SP Picker`) if `UnspentSP > 0` (stays open when tapping elsewhere; zero shift while spending SP) or the full `#stats-sheet` if `0`.
  - When `UnspentSP > 0`, pulses a golden `+` for `15s`, then settles into a shimmering outline with rising particles.
- **Center bars:** Bot name + Green HP & Blue EP bars with independent dynamic dividers (HP `2→10` up to `3,000 HP`; EP offset `-1`, `1→9` up to `500 EP` so ticks never align) + `10`-segment XP bar.
- **Bag button (bottom-right):** `I` / `Tab`, showing `used/200` (or `CLOSE ×` when Inventory is open).

### System Messages & Mobile Screen
- System messages (`<output>`) render as single-line **borderless** (`border: none`) pill whispers (`18×18` sprites + stat/gold tokens; pickups show **sprite-only** `34×34` chips).
- Messages and chest/bag loot sit above the visible HUD or lobby dock, clearing any camp actions and open panels. With Inventory open, center them 5px below Sell Area, or below the bag when away from the trader. Reserve the gap before showing loot so controls stay still.
- Mobile touch defaults to fullscreen (`requestFullscreen({ navigationUI: "hide" })` on `click` in tabs; `"display": "fullscreen"` PWA via `manifest.webmanifest` when added to Home Screen so no browser exit-fullscreen card appears) with tandem keep-awake.
