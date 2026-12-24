import { type Quality, qualityFromMarks, qualityName, QUALITY_COLORS, withQuality } from "./quality";
import { sfx } from "./audio";
import type { Bag } from "./bag";
import { FISH_SPECIES_GRADES, ITEMS, LOOT, getItemIcon, withEnchantMeta } from "./equipment";
import {
  type ConsumeRefineResult,
  REFINE_RECIPES,
  type RefineRecipe,
  canAffordRefine,
  consumeRefineInputsWithGrade,
  createRefineMinigame,
  findRefineRecipeForOutput,
  maxAffordableRefineBatch,
  resolveRefineOption,
} from "./refining";

type WorkbenchView = "home" | "pick" | "work";
type WorkbenchMode = "craft" | "refine";
type CraftCategory = "ammo" | "weapons" | "cloth" | "leather" | "metal" | "back" | "wings";

interface CraftPart {
  key: string;
  x0: number;
  x1: number;
}

interface CraftIngredient {
  id: string;
  qty: number;
  altId?: string;
  altQty?: number;
}

interface TierInput {
  id: string;
  qty: number;
  altId?: string;
  altQty?: number;
  star: 0 | 1 | 2 | 3;
}

interface CraftRecipeDef {
  id: string;
  category: CraftCategory;
  name: string;
  shortName: string;
  icon: string;
  kind: "arrows" | "quiver_refill" | "gold_shots" | "gear" | "wings";
  outputId?: string;
  /** For `kind: "wings"`: prefix like `"wings-seraph"` paired with `star` `0..3` and per-star `wingStarInputs`. */
  wingPrefix?: "wings-seraph" | "wings-abyss" | "wings-astral";
  wingStarInputs?: readonly (readonly CraftIngredient[])[];
  yield: number;
  perfectYield?: number;
  requiresForge?: boolean;
  maxBatch: number;
  fixed: readonly CraftIngredient[];
  tierInputs?: readonly TierInput[];
  marks: number;
  ring: number;
  gap: readonly [number, number];
}

const ARROW_MARKS: readonly [number, number, number, number] = [3, 4, 5, 6];
const ARROW_RINGS: readonly [number, number, number, number] = [1.68, 1.6, 1.5, 1.42];
const ARROW_GAPS: readonly (readonly [number, number])[] = [
  [0.63, 1.24],
  [0.57, 1.09],
  [0.53, 0.97],
  [0.49, 0.9],
];
const ARROW_PARTS: readonly CraftPart[] = [
  { key: "fletching", x0: 8, x1: 24 },
  { key: "shaft", x0: 34, x1: 68 },
  { key: "tip", x0: 78, x1: 92 },
];
const GENERIC_PARTS: readonly CraftPart[] = [
  { key: "fletching", x0: 20, x1: 38 },
  { key: "shaft", x0: 42, x1: 58 },
  { key: "tip", x0: 62, x1: 80 },
];

function makeArmorRecipe(
  category: "weapons" | "cloth" | "leather" | "metal" | "back",
  itemId: string,
  shortName: string,
  fixed: readonly CraftIngredient[],
  requiresForge = false
): CraftRecipeDef {
  const def = ITEMS[itemId];
  return {
    id: `craft-${itemId}`,
    category,
    name: def?.name ?? shortName,
    shortName,
    icon: getItemIcon(itemId) || "./equipment/icons/cloth-chest-0.png",
    kind: "gear",
    outputId: itemId,
    yield: 1,
    requiresForge,
    maxBatch: 1,
    fixed,
    marks: requiresForge ? 4 : 3,
    ring: 1.56,
    gap: [0.56, 1.04],
  };
}

export const CRAFT_RECIPES: readonly CraftRecipeDef[] = [
  // --- Ammo & Shots ---
  {
    id: "arrows",
    category: "ammo",
    name: "Arrows",
    shortName: "Arrows",
    icon: "./equipment/icons/ammo-arrow-0.png",
    kind: "arrows",
    yield: 6,
    maxBatch: 5,
    fixed: [
      { id: "loot-arrow-shafts", qty: 2 },
      { id: "loot-feather", qty: 3 },
    ],
    tierInputs: [
      { id: "loot-wood-scraps", qty: 1, star: 0 },
      { id: "loot-stone-tips", qty: 1, star: 1 },
      { id: "loot-iron-ingot", qty: 1, altId: "loot-metal-scraps", altQty: 2, star: 2 },
      { id: "loot-bronze", qty: 1, star: 3 },
    ],
    marks: 3,
    ring: 1.65,
    gap: [0.6, 1.15],
  },
  {
    id: "gold-shots",
    category: "ammo",
    name: "Gold Shots",
    shortName: "Gold Shots ×10",
    icon: "./hud/gold-shot.png",
    kind: "gold_shots",
    outputId: "loot-gold-shot",
    yield: 10,
    perfectYield: 13,
    maxBatch: 3,
    fixed: [
      { id: "loot-gold-dust", qty: 1 },
      { id: "loot-sacred-essence", qty: 1 },
      { id: "loot-brittle-shells", qty: 1 },
    ],
    marks: 4,
    ring: 1.5,
    gap: [0.52, 0.98],
  },
  {
    id: "quiver-refill",
    category: "ammo",
    name: "Quiver Refill",
    shortName: "Refill +100",
    icon: "./equipment/icons/back-quiver-0.png",
    kind: "quiver_refill",
    yield: 100,
    perfectYield: 125,
    maxBatch: 1,
    fixed: [
      { id: "loot-arrow-shafts", qty: 3 },
      { id: "loot-feather", qty: 6 },
    ],
    marks: 4,
    ring: 1.54,
    gap: [0.54, 1.0],
  },
  {
    id: "craft-rod-0",
    category: "ammo",
    name: "Improvised Willow Rod",
    shortName: "Willow Rod 0★",
    icon: "./equipment/icons/weapon-rod-0.png",
    kind: "gear",
    outputId: "weapon-rod-0",
    yield: 1,
    maxBatch: 1,
    fixed: [
      { id: "loot-arrow-shafts", qty: 1, altId: "loot-firewood", altQty: 1 },
      { id: "loot-coarse-thread", qty: 1, altId: "loot-silk-cord", altQty: 1 },
    ],
    marks: 3,
    ring: 1.58,
    gap: [0.56, 1.04],
  },
  {
    id: "craft-dragonfly-lure",
    category: "ammo",
    name: "Gilded Dragonfly Lure",
    shortName: "Dragonfly ×1",
    icon: "./equipment/icons/loot-bait-dragonfly.png",
    kind: "gold_shots",
    outputId: "loot-bait-dragonfly",
    yield: 1,
    perfectYield: 2,
    maxBatch: 3,
    fixed: [
      { id: "loot-gold-dust", qty: 1 },
      { id: "loot-sacred-essence", qty: 1 },
      { id: "loot-feather", qty: 2 },
      { id: "loot-silk-cord", qty: 1 },
    ],
    marks: 4,
    ring: 1.52,
    gap: [0.52, 0.98],
  },

  // --- 0★ Starter Combat Weapons (Workbench + Field Forge) ---
  makeArmorRecipe("weapons", "weapon-club-0", "Wooden Club", [
    { id: "loot-firewood", qty: 2 },
    { id: "loot-coarse-thread", qty: 1 },
  ]),
  makeArmorRecipe("weapons", "weapon-shank-0", "Rusty Shank", [
    { id: "loot-stone-tips", qty: 1 },
    { id: "loot-arrow-shafts", qty: 1 },
    { id: "loot-leather-straps", qty: 1 },
  ]),
  makeArmorRecipe("weapons", "weapon-hammer-0", "Stone Hammer", [
    { id: "loot-stone", qty: 2 },
    { id: "loot-firewood", qty: 1 },
    { id: "loot-leather-straps", qty: 1 },
  ]),
  makeArmorRecipe("weapons", "weapon-bow-0", "Short Bow", [
    { id: "loot-firewood", qty: 2 },
    { id: "loot-silk-cord", qty: 2 },
    { id: "loot-leather-straps", qty: 1 },
  ]),
  makeArmorRecipe(
    "weapons",
    "weapon-mace-0",
    "Iron Mace",
    [
      { id: "loot-iron-ingot", qty: 1 },
      { id: "loot-firewood", qty: 1 },
      { id: "loot-leather-straps", qty: 1 },
    ],
    true
  ),
  makeArmorRecipe(
    "weapons",
    "weapon-axe-0",
    "Hand Axe",
    [
      { id: "loot-iron-ingot", qty: 2 },
      { id: "loot-firewood", qty: 1 },
      { id: "loot-leather-straps", qty: 1 },
    ],
    true
  ),
  makeArmorRecipe(
    "weapons",
    "weapon-sword-0",
    "Iron Shortsword",
    [
      { id: "loot-iron-ingot", qty: 2 },
      { id: "loot-leather-straps", qty: 1 },
    ],
    true
  ),
  makeArmorRecipe(
    "weapons",
    "weapon-spear-0",
    "Iron Spear",
    [
      { id: "loot-iron-ingot", qty: 2 },
      { id: "loot-firewood", qty: 2 },
      { id: "loot-leather-straps", qty: 1 },
    ],
    true
  ),

  // --- Cloth 0★ (2× Thread) ---
  makeArmorRecipe("cloth", "cloth-head-0", "Cloth Cap", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 2 },
  ]),
  makeArmorRecipe("cloth", "cloth-shoulders-0", "Cloth Pads", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 2 },
  ]),
  makeArmorRecipe("cloth", "cloth-chest-0", "Cloth Shirt", [
    { id: "loot-cloth-bolt", qty: 2 },
    { id: "loot-coarse-thread", qty: 2 },
  ]),
  makeArmorRecipe("cloth", "cloth-hands-0", "Hand Wraps", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 2 },
  ]),
  makeArmorRecipe("cloth", "cloth-pants-0", "Cloth Pants", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 2 },
  ]),
  makeArmorRecipe("cloth", "cloth-boots-0", "Cloth Shoes", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 2 },
  ]),

  // --- Leather 0★ (2× Leather) ---
  makeArmorRecipe("leather", "leather-head-0", "Leather Cap", [
    { id: "loot-cured-leather", qty: 2 },
    { id: "loot-silk-cord", qty: 1 },
  ]),
  makeArmorRecipe("leather", "leather-shoulders-0", "Hide Pads", [
    { id: "loot-cured-leather", qty: 2 },
    { id: "loot-silk-cord", qty: 1 },
  ]),
  makeArmorRecipe("leather", "leather-chest-0", "Hide Vest", [
    { id: "loot-cured-leather", qty: 4 },
    { id: "loot-silk-cord", qty: 1 },
  ]),
  makeArmorRecipe("leather", "leather-hands-0", "Wrist Straps", [
    { id: "loot-cured-leather", qty: 2 },
    { id: "loot-silk-cord", qty: 1 },
  ]),
  makeArmorRecipe("leather", "leather-pants-0", "Half-Chaps", [
    { id: "loot-cured-leather", qty: 2 },
    { id: "loot-silk-cord", qty: 1 },
  ]),
  makeArmorRecipe("leather", "leather-boots-0", "Hide Sandals", [
    { id: "loot-cured-leather", qty: 2 },
    { id: "loot-silk-cord", qty: 1 },
  ]),

  // --- Metal 0★ (3× Mats · Field Forge required) ---
  makeArmorRecipe(
    "metal",
    "metal-head-0",
    "Iron Pot-Cap",
    [
      { id: "loot-iron-ingot", qty: 3 },
      { id: "loot-leather-straps", qty: 3 },
    ],
    true
  ),
  makeArmorRecipe(
    "metal",
    "metal-shoulders-0",
    "Iron Scraps",
    [
      { id: "loot-iron-ingot", qty: 3 },
      { id: "loot-leather-straps", qty: 3 },
    ],
    true
  ),
  makeArmorRecipe(
    "metal",
    "metal-chest-0",
    "Plate Harness",
    [
      { id: "loot-iron-ingot", qty: 6 },
      { id: "loot-leather-straps", qty: 3 },
    ],
    true
  ),
  makeArmorRecipe(
    "metal",
    "metal-hands-0",
    "Iron Splints",
    [
      { id: "loot-iron-ingot", qty: 3 },
      { id: "loot-leather-straps", qty: 3 },
    ],
    true
  ),
  makeArmorRecipe(
    "metal",
    "metal-pants-0",
    "Iron Leggings",
    [
      { id: "loot-iron-ingot", qty: 3 },
      { id: "loot-leather-straps", qty: 3 },
    ],
    true
  ),
  makeArmorRecipe(
    "metal",
    "metal-boots-0",
    "Iron Clogs",
    [
      { id: "loot-iron-ingot", qty: 3 },
      { id: "loot-leather-straps", qty: 3 },
    ],
    true
  ),

  // --- Back Gear 0★ ---
  makeArmorRecipe("back", "back-cape-0", "Half-Mantel", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 1 },
    { id: "loot-leather-straps", qty: 1 },
  ]),
  makeArmorRecipe("back", "back-cloak-0", "Linen Cape", [
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-coarse-thread", qty: 1 },
    { id: "loot-leather-straps", qty: 1 },
  ]),
  makeArmorRecipe("back", "back-quiver-0", "Quiver (200)", [
    { id: "loot-cured-leather", qty: 1 },
    { id: "loot-silk-cord", qty: 1 },
    { id: "loot-sacred-essence", qty: 1 },
    { id: "loot-arrow-shafts", qty: 2 },
    { id: "loot-feather", qty: 6 },
  ]),
  makeArmorRecipe("back", "back-pack-0", "Bindle-Sack", [
    { id: "loot-cured-leather", qty: 1 },
    { id: "loot-cloth-bolt", qty: 1 },
    { id: "loot-leather-straps", qty: 1 },
  ]),

  // --- Arcane 3D Wings (0★–3★ escalating recipes: Chaos Gems, Grace Feathers, Sacred Essence, Aether Quartz) ---
  {
    id: "craft-wings-seraph",
    category: "wings",
    name: "Seraph Wings",
    shortName: "Seraph Wings",
    icon: "./equipment/icons/wings-seraph-2.png",
    kind: "wings",
    wingPrefix: "wings-seraph",
    yield: 1,
    maxBatch: 1,
    fixed: [],
    wingStarInputs: [
      [
        { id: "loot-chaos-gem", qty: 1 },
        { id: "loot-sacred-essence", qty: 1 },
        { id: "loot-gold-dust", qty: 1 },
        { id: "loot-feather", qty: 10 },
      ],
      [
        { id: "loot-chaos-gem", qty: 2 },
        { id: "loot-grace-feather", qty: 1 },
        { id: "loot-sacred-essence", qty: 2 },
        { id: "loot-gold-dust", qty: 2 },
        { id: "loot-feather", qty: 16 },
      ],
      [
        { id: "loot-chaos-gem", qty: 4 },
        { id: "loot-grace-feather", qty: 3 },
        { id: "loot-sacred-essence", qty: 4 },
        { id: "loot-gold-dust", qty: 3 },
        { id: "loot-feather", qty: 24 },
      ],
      [
        { id: "loot-chaos-gem", qty: 7 },
        { id: "loot-grace-feather", qty: 6 },
        { id: "loot-sacred-essence", qty: 6 },
        { id: "loot-gold-dust", qty: 5 },
        { id: "loot-feather", qty: 36 },
      ],
    ],
    marks: 4,
    ring: 1.5,
    gap: [0.54, 1.0],
  },
  {
    id: "craft-wings-abyss",
    category: "wings",
    name: "Abyss Wings",
    shortName: "Abyss Wings",
    icon: "./equipment/icons/wings-abyss-2.png",
    kind: "wings",
    wingPrefix: "wings-abyss",
    yield: 1,
    maxBatch: 1,
    fixed: [],
    wingStarInputs: [
      [
        { id: "loot-chaos-gem", qty: 1 },
        { id: "loot-sacred-essence", qty: 1 },
        { id: "loot-cured-leather", qty: 1 },
        { id: "loot-feather", qty: 10 },
      ],
      [
        { id: "loot-chaos-gem", qty: 2 },
        { id: "loot-grace-feather", qty: 1 },
        { id: "loot-sacred-essence", qty: 2 },
        { id: "loot-cured-leather", qty: 2 },
        { id: "loot-feather", qty: 16 },
      ],
      [
        { id: "loot-chaos-gem", qty: 4 },
        { id: "loot-grace-feather", qty: 3 },
        { id: "loot-sacred-essence", qty: 4 },
        { id: "loot-gold-dust", qty: 3 },
        { id: "loot-iron-ingot", qty: 2 },
      ],
      [
        { id: "loot-chaos-gem", qty: 7 },
        { id: "loot-grace-feather", qty: 6 },
        { id: "loot-sacred-essence", qty: 6 },
        { id: "loot-gold-dust", qty: 5 },
        { id: "loot-bronze", qty: 4 },
      ],
    ],
    marks: 4,
    ring: 1.5,
    gap: [0.54, 1.0],
  },
  {
    id: "craft-wings-astral",
    category: "wings",
    name: "Astral Wings",
    shortName: "Astral Wings",
    icon: "./equipment/icons/wings-astral-2.png",
    kind: "wings",
    wingPrefix: "wings-astral",
    yield: 1,
    maxBatch: 1,
    fixed: [],
    wingStarInputs: [
      [
        { id: "loot-chaos-gem", qty: 1 },
        { id: "loot-sacred-essence", qty: 1 },
        { id: "loot-aether-quartz", qty: 1 },
        { id: "loot-feather", qty: 10 },
      ],
      [
        { id: "loot-chaos-gem", qty: 2 },
        { id: "loot-grace-feather", qty: 1 },
        { id: "loot-sacred-essence", qty: 2 },
        { id: "loot-aether-quartz", qty: 2 },
        { id: "loot-feather", qty: 16 },
      ],
      [
        { id: "loot-chaos-gem", qty: 4 },
        { id: "loot-grace-feather", qty: 3 },
        { id: "loot-sacred-essence", qty: 4 },
        { id: "loot-gold-dust", qty: 3 },
        { id: "loot-aether-quartz", qty: 3 },
      ],
      [
        { id: "loot-chaos-gem", qty: 7 },
        { id: "loot-grace-feather", qty: 6 },
        { id: "loot-sacred-essence", qty: 6 },
        { id: "loot-gold-dust", qty: 5 },
        { id: "loot-aether-quartz", qty: 5 },
      ],
    ],
    marks: 4,
    ring: 1.5,
    gap: [0.54, 1.0],
  },
];

const CATEGORIES: readonly { id: CraftCategory; label: string; icon: string }[] = [
  { id: "ammo", label: "Ammo", icon: "./equipment/icons/ammo-arrow-2.png" },
  { id: "weapons", label: "Weaps", icon: "./equipment/icons/weapon-sword.png" },
  { id: "cloth", label: "Cloth", icon: "./equipment/icons/cloth-chest-0.png" },
  { id: "leather", label: "Hide", icon: "./equipment/icons/leather-chest-0.png" },
  { id: "metal", label: "Metal", icon: "./equipment/icons/metal-chest-0.png" },
  { id: "back", label: "Back", icon: "./equipment/icons/back-cape-1.png" },
  { id: "wings", label: "Wings", icon: "./equipment/icons/wings-seraph-2.png" },
];

type TapQuality = "perfect" | "good" | "miss";

interface Mark {
  part: CraftPart;
  x: number;
  y: number;
  spawnAt: number;
  dur: number;
  el: HTMLButtonElement | null;
  ringEl: HTMLElement | null;
  result: TapQuality | null;
}

const PERFECT_FROM = 0.78;
const COUNTDOWN = 1.5;
const GOOD_FROM = 0.42;
const PERFECT_LATE_SEC = 0.16;
const LATE_GRACE = 0.26;
const STAR_COLORS = ["#c8c4b8", "#f3f6fa", "#78b8ff", "#ffd466"];

const CSS = `
#craft-pop{
  position:absolute;left:50%;bottom:var(--hud-bottom);transform:translateX(-50%);z-index:24;
  width:min(336px,calc(100% - 12px));background:rgba(0,0,0,0.82);
  border:1.5px solid #6b5a42;border-radius:8px;box-shadow:0 8px 24px #000c;
  padding:8px;display:flex;flex-direction:column;gap:8px;color:#f5efe0;
  box-sizing:border-box;
}
#craft-pop.in-arena{bottom:calc(var(--hud-bottom) + 96px)}
#craft-pop[hidden]{display:none}
.cr-head{display:flex;align-items:center;gap:6px;min-height:36px}
.cr-back{
  height:36px;padding:0 11px;border-radius:6px;border:1.5px solid #6b5a42;background:#221b13;
  color:#f5e6c4;font:800 12px/1 system-ui;cursor:pointer;flex-shrink:0;
  display:inline-flex;align-items:center;gap:4px;max-width:134px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.cr-back:active{background:#34291c}
.cr-back[hidden]{display:none}
.cr-title{
  flex:1;min-width:0;display:inline-flex;align-items:center;gap:6px;
  font:900 14px/1.1 system-ui;color:#fff4d4;letter-spacing:.3px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.cr-title img{width:24px;height:24px;image-rendering:pixelated;object-fit:contain;flex-shrink:0}
.cr-close{
  width:36px;height:36px;border-radius:6px;border:1.5px solid #6b5a42;background:#221b13;
  color:#e6dec8;font:800 18px/1 system-ui;cursor:pointer;padding:0;flex-shrink:0;
}
.cr-close:active{background:#3a2822}
#craft-pop .cr-close,#craft-pop .cr-back{position:relative;z-index:5}

/* View 1: Entry Home — Two Big Iconic Buttons */
.cr-home{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cr-home[hidden]{display:none}
.cr-home-btn{
  position:relative;min-height:92px;padding:12px 8px;border-radius:8px;
  border:2px solid #806949;background:linear-gradient(180deg,#2c2216 0%,#1a140d 100%);
  color:#fff6dc;cursor:pointer;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:7px;box-shadow:inset 0 1px 0 rgba(255,236,184,0.16);
}
.cr-home-btn:active{transform:scale(0.98);border-color:#f2c95a;background:#3a2b17}
.cr-home-btn img{width:38px;height:38px;image-rendering:pixelated;object-fit:contain;filter:drop-shadow(0 2px 3px #000a)}
.cr-home-btn b{font:900 15px/1 system-ui;letter-spacing:.7px}
.cr-home-btn.ready{border-color:#c9a653}
.cr-dot{
  position:absolute;top:7px;right:7px;width:8px;height:8px;border-radius:50%;
  background:#6ef250;box-shadow:0 0 6px #5ce03c;
}

/* View 2: Grid Recipe Picker (Zero Horizontal Scrollbars) */
.cr-pick{display:flex;flex-direction:column;gap:8px}
.cr-pick[hidden]{display:none}
.cr-cats{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.cr-cats[hidden]{display:none}
.cr-cat{
  position:relative;min-height:44px;padding:4px 6px;border-radius:6px;
  border:1.5px solid #4e4233;background:#19140f;color:#c7ba9d;
  cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;
  font:800 11px/1 system-ui;
}
.cr-cat img{width:22px;height:22px;image-rendering:pixelated;object-fit:contain}
.cr-cat.active{border-color:#f0c658;background:#382914;color:#fff6dc}
.cr-cat .cr-dot{top:4px;right:4px;width:6px;height:6px}

.cr-grid-craft{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.cr-card{
  position:relative;min-height:54px;padding:6px 8px;border-radius:6px;
  border:1.5px solid #524535;background:#1a1510;color:#e8dfc8;
  cursor:pointer;display:flex;align-items:center;gap:8px;text-align:left;
}
.cr-card:active{background:#342716;border-color:#f2c95a}
.cr-card img{width:30px;height:30px;image-rendering:pixelated;object-fit:contain;flex-shrink:0}
.cr-card span{font:800 11.5px/1.15 system-ui;color:#f5ebd2}
.cr-card.ready{border-color:#8cb864;background:#1f2416}
.cr-card.locked{opacity:.52}
.cr-card .cr-dot{top:5px;right:5px;width:7px;height:7px}

.cr-grid-refine{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.cr-tile{
  position:relative;min-height:44px;padding:3px 3px;border-radius:6px;
  border:1.5px solid #524535;background:#1a1510;color:#e8dfc8;
  cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  text-align:center;
}
.cr-tile:active{background:#342716;border-color:#f2c95a}
.cr-tile img{width:24px;height:24px;image-rendering:pixelated;object-fit:contain}
.cr-tile b{font:800 9.5px/1.08 system-ui;color:#f5ebd2}
.cr-tile.ready{border-color:#8cb864;background:#1f2416}
.cr-tile.locked{opacity:.52}
.cr-tile .cr-dot{top:4px;right:4px;width:6px;height:6px}
.cr-lock-ico{position:absolute;top:3px;left:4px;font-size:10px;line-height:1}

/* View 3: Focused Single-Recipe Card */
.cr-work{display:flex;flex-direction:column;gap:8px}
.cr-work[hidden]{display:none}
.cr-tiers{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.cr-tiers[hidden]{display:none}
.cr-tier{
  min-height:46px;padding:4px;border-radius:6px;border:1.5px solid #524535;
  background:#1a1510;color:#e6dec8;cursor:pointer;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  font:800 11px/1 system-ui;
}
.cr-tier img{width:20px;height:20px;image-rendering:pixelated;object-fit:contain}
.cr-tier.active{border-color:#f2c95a;background:#3a2b14;color:#fff6d6}
.cr-tier.empty{opacity:.44}

.cr-ings{display:flex;flex-wrap:wrap;gap:6px}
.cr-ing{
  min-height:38px;padding:4px 9px;border-radius:6px;border:1.5px solid #4c4132;
  background:rgba(24,19,14,0.88);display:inline-flex;align-items:center;gap:6px;
  font:800 12px/1 system-ui;
}
.cr-ing img{width:22px;height:22px;image-rendering:pixelated;object-fit:contain}
.cr-ing.ok{color:#a8f08a;border-color:#4b723b}
.cr-ing.miss{color:#ff8f7c;border-color:#8a3f34}

.cr-jump{
  width:100%;min-height:44px;padding:6px 12px;border-radius:6px;
  border:1.5px solid #d4a64a;background:#35250f;color:#ffe9a4;
  font:800 12.5px/1 system-ui;cursor:pointer;
  display:flex;align-items:center;justify-content:center;gap:6px;
}
.cr-jump[hidden]{display:none}
.cr-jump:active{background:#4a3416}

.cr-banner{
  min-height:36px;padding:6px 10px;border-radius:6px;border:1px solid #5c4d39;
  background:rgba(28,22,15,0.9);display:flex;align-items:center;justify-content:center;gap:7px;
  font:800 12px/1.2 system-ui;color:#f5ebd2;text-align:center;
}
.cr-banner[hidden]{display:none}
.cr-banner.warn{border-color:#8f4438;color:#ff9b85;background:rgba(48,18,14,0.85)}
.cr-banner img{width:22px;height:22px;image-rendering:pixelated;object-fit:contain;flex-shrink:0}

.cr-actions{display:flex;align-items:stretch;gap:8px;min-height:50px}
.cr-batch{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}
.cr-batch[hidden]{display:none}
.cr-batch button{
  width:44px;height:50px;border-radius:6px;border:1.5px solid #6b5a42;background:#241c13;
  color:#ffe694;font:900 20px/1 system-ui;cursor:pointer;padding:0;
}
.cr-batch button:disabled{opacity:.36;cursor:default}
.cr-batch span{min-width:34px;text-align:center;font:900 14px/1 system-ui;color:#ffe89e}
.cr-go{
  flex:1;min-height:50px;padding:8px 14px;border-radius:7px;
  border:2px solid #e6be5a;background:linear-gradient(180deg,#745220 0%,#472f10 100%);
  color:#fff7dc;font:900 15px/1 system-ui;letter-spacing:.5px;cursor:pointer;
  box-shadow:inset 0 1px 0 rgba(255,244,200,0.28);
}
.cr-go:active:not(:disabled){transform:scale(0.985)}
.cr-go:disabled{opacity:.4;cursor:default;border-color:#63533d;background:#261f17}

/* View 4: Distraction-Free 132px Mini-Game Arena */
.cr-arena{display:flex;flex-direction:column;gap:6px}
.cr-arena[hidden]{display:none}
.craft-bench{
  position:relative;height:132px;border-radius:6px;overflow:hidden;border:2px solid #6b5a42;
  background:#3a2716 url(./craft/workbench.png) center/cover no-repeat;image-rendering:pixelated;
  box-shadow:inset 0 2px 10px #000a;touch-action:none;
}
.craft-bench[hidden]{display:none}
.craft-long{
  position:absolute;left:4%;top:50%;width:92%;height:auto;transform:translateY(-50%);
  image-rendering:pixelated;pointer-events:none;filter:drop-shadow(0 2px 0 #0008);
}
.craft-blueprint{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;
}
.craft-blueprint img{
  width:64px;height:64px;image-rendering:pixelated;object-fit:contain;
  filter:drop-shadow(0 3px 5px #000c);
}
.refine-canvas{
  display:block;width:100%;height:132px;border-radius:6px;image-rendering:pixelated;
  touch-action:none;cursor:pointer;
}
.refine-canvas[hidden]{display:none}
.craft-mark{
  position:absolute;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;padding:0;
  background:radial-gradient(circle,#fff6c8 0 20%,rgba(255,226,120,.45) 21% 48%,rgba(0,0,0,.25) 49%,transparent 52%);
  border:3px solid #ffe27a;box-shadow:0 0 10px #ffd54acc,0 0 0 2px #000a;cursor:pointer;touch-action:manipulation;
}
.craft-ring{
  position:absolute;inset:-3px;border-radius:50%;border:3.5px solid #fff;pointer-events:none;
  box-shadow:0 0 6px #fff9,0 0 0 1.5px #000a;
}
.craft-pop-txt{
  position:absolute;transform:translate(-50%,-50%);pointer-events:none;font:900 13px/1 system-ui;
  text-shadow:0 1px 0 #000,0 -1px 0 #000,1px 0 0 #000,-1px 0 0 #000;
  animation:craftPop .55s ease-out forwards;
}
@keyframes craftPop{
  0%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}
  100%{opacity:0;transform:translate(-50%,-155%) scale(1)}
}
.craft-flash{
  position:absolute;width:66px;height:66px;margin:-33px 0 0 -33px;border-radius:50%;pointer-events:none;
  animation:craftFlash .35s ease-out forwards;
}
@keyframes craftFlash{
  0%{opacity:.95;transform:scale(.45)}
  100%{opacity:0;transform:scale(1.3)}
}
.craft-count{
  position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;
  font:900 36px/1 system-ui;color:#fff6d6;text-shadow:0 2px 0 #000,0 0 14px #ffb830cc;
}
.craft-count:empty{display:none}
`;

export interface CraftingStationState {
  campLit: boolean;
  hasForge: boolean;
  isDev: boolean;
}

export interface QuiverRefillInfo {
  equipped: boolean;
  arrows: number;
  capacity: number;
  arrowId: string;
}

export interface CraftingOptions {
  host: HTMLElement;
  bag: Bag;
  onOverflowDrop: (id: string, qty: number, meta?: Record<string, unknown>) => void;
  onBagChanged: () => void;
  onLayout: () => void;
  toast: (text: string, sec?: number, icon?: string) => void;
  getStationState: () => CraftingStationState;
  getQuiverRefillState: () => QuiverRefillInfo;
  onApplyQuiverRefill: (addQty: number, quality: Quality) => number;
  getExtraGrace?: () => number;
  spendExtraGrace?: (amt: number) => number;
}

export function createCraftingUI(opts: CraftingOptions) {
  if (!document.getElementById("craft-css")) {
    const st = document.createElement("style");
    st.id = "craft-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  const { bag } = opts;
  const el = document.createElement("div");
  el.id = "craft-pop";
  el.hidden = true;
  el.innerHTML = `
    <div class="cr-head">
      <button type="button" class="cr-back" data-back hidden>← Back</button>
      <div class="cr-title" data-title>WORKBENCH</div>
      <button type="button" class="cr-close" aria-label="Close">×</button>
    </div>

    <div class="cr-home" data-home>
      <button type="button" class="cr-home-btn" data-go-craft>
        <img src="./hud/craft.png" alt="">
        <b>CRAFT</b>
      </button>
      <button type="button" class="cr-home-btn" data-go-refine>
        <img src="./equipment/icons/loot-iron-ingot.png" alt="">
        <b>REFINE</b>
      </button>
    </div>

    <div class="cr-pick" data-pick hidden>
      <div class="cr-cats" data-cats></div>
      <div data-grid></div>
    </div>

    <div class="cr-work" data-work hidden>
      <div class="cr-tiers" data-tiers hidden></div>
      <div class="cr-ings" data-ings></div>
      <button type="button" class="cr-jump" data-jump hidden></button>
      <div class="cr-banner" data-banner hidden></div>
      <div class="cr-actions">
        <div class="cr-batch" data-batch hidden>
          <button type="button" data-bdec>−</button>
          <span data-bval>×1</span>
          <button type="button" data-binc>+</button>
        </div>
        <button type="button" class="cr-go" data-go>CRAFT</button>
      </div>
    </div>

    <div class="cr-arena" data-arena hidden>
      <div class="craft-bench" data-bench hidden>
        <img class="craft-long" data-long alt="">
        <div class="craft-blueprint" data-bp hidden><img alt=""></div>
        <span class="craft-count" data-count></span>
      </div>
      <canvas class="refine-canvas" data-rcanvas hidden></canvas>
    </div>
    <div class="win-resize-handle" data-win-resize aria-label="Resize crafting window"></div>
  `;
  opts.host.appendChild(el);
  el.addEventListener("pointerdown", e => e.stopPropagation());

  const backBtn = el.querySelector<HTMLButtonElement>("[data-back]")!;
  const titleEl = el.querySelector<HTMLElement>("[data-title]")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".cr-close")!;
  const homeEl = el.querySelector<HTMLElement>("[data-home]")!;
  const goCraftHomeBtn = el.querySelector<HTMLButtonElement>("[data-go-craft]")!;
  const goRefineHomeBtn = el.querySelector<HTMLButtonElement>("[data-go-refine]")!;
  const pickEl = el.querySelector<HTMLElement>("[data-pick]")!;
  const catsEl = el.querySelector<HTMLElement>("[data-cats]")!;
  const gridEl = el.querySelector<HTMLElement>("[data-grid]")!;
  const workEl = el.querySelector<HTMLElement>("[data-work]")!;
  const tiersEl = el.querySelector<HTMLElement>("[data-tiers]")!;
  const ingsEl = el.querySelector<HTMLElement>("[data-ings]")!;
  const jumpBtn = el.querySelector<HTMLButtonElement>("[data-jump]")!;
  const bannerEl = el.querySelector<HTMLElement>("[data-banner]")!;
  const batchWrap = el.querySelector<HTMLElement>("[data-batch]")!;
  const bDecBtn = el.querySelector<HTMLButtonElement>("[data-bdec]")!;
  const bValEl = el.querySelector<HTMLElement>("[data-bval]")!;
  const bIncBtn = el.querySelector<HTMLButtonElement>("[data-binc]")!;
  const goBtn = el.querySelector<HTMLButtonElement>("[data-go]")!;
  const arenaEl = el.querySelector<HTMLElement>("[data-arena]")!;
  const benchEl = el.querySelector<HTMLElement>("[data-bench]")!;
  const longImg = el.querySelector<HTMLImageElement>("[data-long]")!;
  const bpWrap = el.querySelector<HTMLElement>("[data-bp]")!;
  const bpImg = bpWrap.querySelector<HTMLImageElement>("img")!;
  const countEl = el.querySelector<HTMLElement>("[data-count]")!;
  const rCanvas = el.querySelector<HTMLCanvasElement>("[data-rcanvas]")!;

  let view: WorkbenchView = "home";
  let mode: WorkbenchMode = "craft";
  let activeCat: CraftCategory = "ammo";
  let craftRecipe: CraftRecipeDef = CRAFT_RECIPES[0];
  let refineRecipe: RefineRecipe = REFINE_RECIPES[0];
  let returnToCraft: CraftRecipeDef | null = null;
  let tierStar: 0 | 1 | 2 | 3 = 0;
  let batch = 1;
  let refineBatch = 1;
  let resultHtml = "";

  // Craft mini-game state
  let playingCraft = false;
  let roundBatch = 1;
  let marks: Mark[] = [];
  let t = 0;
  let goLockUntilMs = 0;

  let refineConsumeInfo: ConsumeRefineResult | null = null;

  const stopArenaRelease = (e: Event) => {
    e.stopPropagation();
  };
  arenaEl.addEventListener("pointerup", stopArenaRelease);
  arenaEl.addEventListener("click", stopArenaRelease);
  benchEl.addEventListener("pointerup", stopArenaRelease);
  benchEl.addEventListener("click", stopArenaRelease);
  rCanvas.addEventListener("pointerup", stopArenaRelease);
  rCanvas.addEventListener("click", stopArenaRelease);

  const refineMG = createRefineMinigame(rCanvas, res => {
    goLockUntilMs = performance.now() + 480;
    const info = refineConsumeInfo;
    refineConsumeInfo = null;
    let baseQty = res.recipe.yield * res.batch;
    if (info && info.fishCount > 0) {
      if (res.recipe.id === "ref-iron-ingot") {
        // 2× Ironsnout per ingot; higher-star fish scale yield cleanly (0★=1, 1★=2, 2★=3, 3★=4 units each)
        baseQty = Math.max(res.batch, Math.floor((info.fishGradeUnits + 1) / 2));
      } else {
        // Refine-only material fishes yield 1/2/3/4 units per fish (0★..3★)
        baseQty = info.fishGradeUnits;
      }
    }
    const outQty = baseQty + res.bonusQty;
    const { added, spilled } = bag.addOrSpill(res.recipe.outputId, outQty, opts.onOverflowDrop, withQuality(undefined, res.quality));
    const def = LOOT[res.recipe.outputId];
    const bonusTag = res.bonusQty > 0 ? ` <span style="color:#9ef28d">(+${res.bonusQty} Perfect!)</span>` : "";
    resultHtml = `<img src="${def?.icon ?? ""}" alt=""><span style="color:${res.perfect ? "#ffd95e" : "#eef6dc"}">+${outQty} ${def?.name ?? res.recipe.name}</span>${bonusTag}${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag)</span>` : ""}`;
    if (spilled > 0) opts.toast(`Bag Full · +${spilled} Ground`, 1.7, def?.icon);
    resultHtml += ` <span style="color:${QUALITY_COLORS[res.quality-1]}">${qualityName(res.quality)}</span>`;
    sfx.playCraftFinish(res.perfect);
    opts.onBagChanged();
    clampRefineBatch();
    render();
    opts.onLayout();
  });

  const isBusy = () => playingCraft || refineMG.isBusy();

  function countCraftMat(id: string): number {
    const base = bag.count(id);
    if (id === "loot-grace-feather" && opts.getExtraGrace) {
      return base + opts.getExtraGrace();
    }
    return base;
  }

  function consumeCraftMat(id: string, need: number): void {
    const fromBag = Math.min(need, bag.count(id));
    if (fromBag > 0) bag.removeById(id, fromBag);
    const rem = need - fromBag;
    if (rem > 0 && id === "loot-grace-feather" && opts.spendExtraGrace) {
      opts.spendExtraGrace(rem);
    }
  }

  function resolveCraftIng(ing: CraftIngredient, mult = 1): { id: string; need: number; have: number; ok: boolean } {
    const pNeed = ing.qty * mult;
    const pHave = countCraftMat(ing.id);
    if (pHave >= pNeed) return { id: ing.id, need: pNeed, have: pHave, ok: true };
    if (ing.altId && ing.altQty) {
      const aNeed = ing.altQty * mult;
      const aHave = countCraftMat(ing.altId);
      if (aHave >= aNeed) return { id: ing.altId, need: aNeed, have: aHave, ok: true };
    }
    return { id: ing.id, need: pNeed, have: pHave, ok: false };
  }

  function resolveTierForCraft(r: CraftRecipeDef, star: 0 | 1 | 2 | 3): TierInput | undefined {
    return r.tierInputs?.find(ti => ti.star === star) ?? r.tierInputs?.[0];
  }

  function craftInputsFor(r: CraftRecipeDef, star: 0 | 1 | 2 | 3): CraftIngredient[] {
    if (r.kind === "wings" && r.wingStarInputs) {
      return [...(r.wingStarInputs[star] ?? r.wingStarInputs[0])];
    }
    const list: CraftIngredient[] = [...r.fixed];
    const ti = resolveTierForCraft(r, star);
    if (ti) list.push({ id: ti.id, qty: ti.qty, altId: ti.altId, altQty: ti.altQty });
    return list;
  }

  function maxCraftBatch(r: CraftRecipeDef, star: 0 | 1 | 2 | 3): number {
    const inputs = craftInputsFor(r, star);
    let maxB = r.maxBatch;
    for (let i = 0; i < inputs.length; i++) {
      const ing = inputs[i];
      let b = Math.floor(countCraftMat(ing.id) / Math.max(1, ing.qty));
      if (ing.altId && ing.altQty) {
        b = Math.max(b, Math.floor(countCraftMat(ing.altId) / Math.max(1, ing.altQty)));
      }
      if (b < maxB) maxB = b;
    }
    return Math.max(0, maxB);
  }

  function craftStationBlockedReason(r: CraftRecipeDef): string | null {
    const st = opts.getStationState();
    if (r.requiresForge && !st.hasForge && !st.isDev) return "⚒️ Needs a Forge Camp";
    if (r.kind === "quiver_refill") {
      const q = opts.getQuiverRefillState();
      if (!q.equipped) return "Equip a Magical Quiver first";
      if (q.arrows >= q.capacity) return `Quiver full (${q.arrows}/${q.capacity})`;
    }
    return null;
  }

  function refineStationBlockedReason(r: RefineRecipe): string | null {
    const st = opts.getStationState();
    if (r.requiresForge && !st.hasForge && !st.isDev) return "⚒️ Needs a Forge Camp";
    if (r.requiresLitFire && !st.campLit && !st.isDev) {
      // Cinderbelly Lamprey already glows hot, allowing Coal extraction without a lit campfire.
      if (r.id === "ref-coal") {
        const cinderIds = FISH_SPECIES_GRADES["loot-fish-cinder-eel"] ?? [];
        if (cinderIds.some(cid => bag.count(cid) >= 1)) return null;
      }
      return "🔥 Light Campfire first";
    }
    return null;
  }

  function isCraftRecipeReady(r: CraftRecipeDef): boolean {
    if (craftStationBlockedReason(r)) return false;
    if (r.kind === "arrows" || r.kind === "wings") {
      return [0, 1, 2, 3].some(s => maxCraftBatch(r, s as 0 | 1 | 2 | 3) > 0);
    }
    return maxCraftBatch(r, 0) > 0;
  }

  function isRefineRecipeReady(r: RefineRecipe): boolean {
    return !refineStationBlockedReason(r) && canAffordRefine(bag, r, 1);
  }

  function pickDefaultArrowTier() {
    if (craftRecipe.kind !== "arrows" && craftRecipe.kind !== "wings") return;
    if (maxCraftBatch(craftRecipe, tierStar) > 0) return;
    for (let i = 3; i >= 0; i--) {
      const st = i as 0 | 1 | 2 | 3;
      if (maxCraftBatch(craftRecipe, st) > 0) {
        tierStar = st;
        return;
      }
    }
    tierStar = 0;
  }

  function clampCraftBatch() {
    const m = maxCraftBatch(craftRecipe, tierStar);
    batch = m > 0 ? Math.max(1, Math.min(batch, m)) : 1;
  }

  function clampRefineBatch() {
    const m = maxAffordableRefineBatch(bag, refineRecipe, 5);
    refineBatch = m > 0 ? Math.max(1, Math.min(refineBatch, m)) : 1;
  }

  function setCount(txt: string) {
    if (countEl.textContent !== txt) countEl.textContent = txt;
  }

  function setView(next: WorkbenchView) {
    view = next;
    render();
    opts.onLayout();
  }

  function render() {
    el.dataset.workbench = mode;
    const st = opts.getStationState();
    const busy = isBusy();
    el.classList.toggle("in-arena", busy);
    el.classList.toggle("view-home", !busy && view === "home");
    el.classList.toggle("view-pick", !busy && view === "pick");
    el.classList.toggle("view-work", !busy && view === "work");
    el.classList.toggle("view-refine", !busy && view === "pick" && mode === "refine");
    el.dataset.winKey = busy
      ? playingCraft
        ? `craft-mg-${craftRecipe.kind}`
        : `refine-mg-${refineRecipe.verb}`
      : view === "home"
        ? "craft-home"
        : `${mode}-${view}`;

    // View 4: Distraction-Free 132px Mini-Game Arena
    if (busy) {
      homeEl.hidden = true;
      pickEl.hidden = true;
      workEl.hidden = true;
      arenaEl.hidden = false;
      backBtn.hidden = true;

      if (playingCraft) {
        benchEl.hidden = false;
        rCanvas.hidden = true;
        const activeOutIcon =
          craftRecipe.kind === "wings" && craftRecipe.wingPrefix
            ? (ITEMS[`${craftRecipe.wingPrefix}-${tierStar}`]?.icon ?? craftRecipe.icon)
            : craftRecipe.icon;
        const activeOutName =
          craftRecipe.kind === "wings" && craftRecipe.wingPrefix
            ? (ITEMS[`${craftRecipe.wingPrefix}-${tierStar}`]?.name ?? craftRecipe.name)
            : craftRecipe.name;
        titleEl.innerHTML = `<img src="${activeOutIcon}" alt=""><span>${activeOutName}</span>`;
        if (craftRecipe.kind === "arrows") {
          longImg.hidden = false;
          bpWrap.hidden = true;
          longImg.src = `./craft/arrow-long-${tierStar}.png`;
        } else {
          longImg.hidden = true;
          bpWrap.hidden = false;
          bpImg.src = activeOutIcon;
        }
      } else {
        benchEl.hidden = true;
        rCanvas.hidden = false;
        const outDef = LOOT[refineRecipe.outputId];
        titleEl.innerHTML = `<img src="${outDef?.icon ?? ""}" alt=""><span>${refineRecipe.verbLabel} ${refineRecipe.shortName}</span>`;
      }
      return;
    }

    arenaEl.hidden = true;

    // View 1: Entry Home (Two Big CRAFT / REFINE Buttons)
    if (view === "home") {
      homeEl.hidden = false;
      pickEl.hidden = true;
      workEl.hidden = true;
      backBtn.hidden = true;
      titleEl.textContent = st.hasForge ? "FORGE & WORKBENCH" : "WORKBENCH";

      const anyCraft = CRAFT_RECIPES.some(isCraftRecipeReady);
      const anyRefine = REFINE_RECIPES.some(isRefineRecipeReady);
      goCraftHomeBtn.classList.toggle("ready", anyCraft);
      goRefineHomeBtn.classList.toggle("ready", anyRefine);
      goCraftHomeBtn.querySelector(".cr-dot")?.remove();
      goRefineHomeBtn.querySelector(".cr-dot")?.remove();
      if (anyCraft) {
        const d = document.createElement("span");
        d.className = "cr-dot";
        goCraftHomeBtn.appendChild(d);
      }
      if (anyRefine) {
        const d = document.createElement("span");
        d.className = "cr-dot";
        goRefineHomeBtn.appendChild(d);
      }
      return;
    }

    // View 2: Zero-Scrollbar Grid Recipe Picker
    if (view === "pick") {
      homeEl.hidden = true;
      pickEl.hidden = false;
      workEl.hidden = true;
      backBtn.hidden = false;
      backBtn.textContent = "← Back";

      if (mode === "craft") {
        titleEl.innerHTML = `<img src="./hud/craft.png" alt=""><span>CRAFT</span>`;
        catsEl.hidden = false;
        catsEl.innerHTML = "";
        for (let i = 0; i < CATEGORIES.length; i++) {
          const c = CATEGORIES[i];
          const catReady = CRAFT_RECIPES.some(r => r.category === c.id && isCraftRecipeReady(r));
          const b = document.createElement("button");
          b.type = "button";
          b.className = `cr-cat${activeCat === c.id ? " active" : ""}`;
          b.innerHTML = `<img src="${c.icon}" alt=""><span>${c.label}</span>${catReady ? '<span class="cr-dot"></span>' : ""}`;
          b.onclick = () => {
            activeCat = c.id;
            sfx.play("ui_click", 0.55);
            render();
          };
          catsEl.appendChild(b);
        }

        const catRecipes = CRAFT_RECIPES.filter(r => r.category === activeCat);
        gridEl.className = "cr-grid-craft";
        gridEl.innerHTML = "";
        for (let i = 0; i < catRecipes.length; i++) {
          const r = catRecipes[i];
          const ready = isCraftRecipeReady(r);
          const locked = Boolean(craftStationBlockedReason(r));
          const b = document.createElement("button");
          b.type = "button";
          b.className = `cr-card${ready ? " ready" : ""}${locked ? " locked" : ""}`;
          b.innerHTML = `${locked && r.requiresForge ? '<span class="cr-lock-ico">⚒️</span>' : ""}<img src="${r.icon}" alt=""><span>${r.shortName}</span>${ready ? '<span class="cr-dot"></span>' : ""}`;
          b.onclick = () => {
            craftRecipe = r;
            returnToCraft = null;
            batch = 1;
            resultHtml = "";
            pickDefaultArrowTier();
            clampCraftBatch();
            sfx.play("ui_click", 0.6);
            setView("work");
          };
          gridEl.appendChild(b);
        }
      } else {
        titleEl.innerHTML = `<img src="./equipment/icons/loot-iron-ingot.png" alt=""><span>REFINE</span>`;
        catsEl.hidden = true;
        gridEl.className = "cr-grid-refine";
        gridEl.innerHTML = "";
        for (let i = 0; i < REFINE_RECIPES.length; i++) {
          const r = REFINE_RECIPES[i];
          const def = LOOT[r.outputId];
          const ready = isRefineRecipeReady(r);
          const locked = Boolean(refineStationBlockedReason(r));
          const lockGlyph = locked ? (r.requiresForge ? "⚒️" : r.requiresLitFire ? "🔥" : "") : "";
          const b = document.createElement("button");
          b.type = "button";
          b.className = `cr-tile${ready ? " ready" : ""}${locked ? " locked" : ""}`;
          const qtyLbl = r.yield > 1 ? ` ×${r.yield}` : "";
          b.innerHTML = `${lockGlyph ? `<span class="cr-lock-ico">${lockGlyph}</span>` : ""}<img src="${def?.icon ?? ""}" alt=""><b>${r.shortName}${qtyLbl}</b>${ready ? '<span class="cr-dot"></span>' : ""}`;
          b.onclick = () => {
            refineRecipe = r;
            returnToCraft = null;
            refineBatch = 1;
            resultHtml = "";
            clampRefineBatch();
            sfx.play("ui_click", 0.6);
            setView("work");
          };
          gridEl.appendChild(b);
        }
      }
      return;
    }

    // View 3: Focused Single-Recipe Card
    homeEl.hidden = true;
    pickEl.hidden = true;
    workEl.hidden = false;
    backBtn.hidden = false;
    backBtn.textContent = returnToCraft ? `← ${returnToCraft.shortName}` : "← Recipes";

    if (mode === "refine") {
      clampRefineBatch();
      const def = LOOT[refineRecipe.outputId];
      const blocked = refineStationBlockedReason(refineRecipe);
      const maxB = maxAffordableRefineBatch(bag, refineRecipe, 5);
      const curB = maxB > 0 ? Math.min(refineBatch, maxB) : 1;
      const outTotal = refineRecipe.yield * curB;

      titleEl.innerHTML = `<img src="${def?.icon ?? ""}" alt=""><span>${refineRecipe.name} ×${outTotal}</span>`;
      tiersEl.hidden = true;
      jumpBtn.hidden = true;

      ingsEl.innerHTML = "";
      for (let i = 0; i < refineRecipe.inputs.length; i++) {
        const res = resolveRefineOption(bag, refineRecipe.inputs[i], curB);
        const span = document.createElement("span");
        span.className = `cr-ing ${res.ok ? "ok" : "miss"}`;
        span.innerHTML = `<img src="${res.opt.icon}" alt=""><span>${res.have} / ${res.need}</span>`;
        ingsEl.appendChild(span);
      }

      if (blocked) {
        bannerEl.hidden = false;
        bannerEl.className = "cr-banner warn";
        bannerEl.textContent = blocked;
      } else if (resultHtml) {
        bannerEl.hidden = false;
        bannerEl.className = "cr-banner";
        bannerEl.innerHTML = resultHtml;
      } else {
        bannerEl.hidden = true;
      }

      batchWrap.hidden = maxB <= 1;
      bValEl.textContent = `×${curB}`;
      bDecBtn.disabled = curB <= 1;
      bIncBtn.disabled = curB >= maxB;

      goBtn.disabled = Boolean(blocked) || maxB <= 0;
      goBtn.textContent = `${refineRecipe.verbLabel.toUpperCase()}${curB > 1 ? ` ×${curB}` : ""}`;
      return;
    }

    // Mode === "craft" focused card
    clampCraftBatch();
    const blocked = craftStationBlockedReason(craftRecipe);
    const maxB = maxCraftBatch(craftRecipe, tierStar);
    const curB = maxB > 0 ? Math.min(batch, maxB) : 1;

    const wingOutItem =
      craftRecipe.kind === "wings" && craftRecipe.wingPrefix
        ? ITEMS[`${craftRecipe.wingPrefix}-${tierStar}`]
        : undefined;
    const headIcon =
      craftRecipe.kind === "arrows"
        ? (LOOT[`ammo-arrow-${tierStar}`]?.icon ?? craftRecipe.icon)
        : wingOutItem?.icon ?? craftRecipe.icon;
    const headName = wingOutItem?.name ?? craftRecipe.name;
    const headSuffix =
      craftRecipe.kind === "arrows"
        ? ` (${tierStar}★) ×${craftRecipe.yield * curB}`
        : craftRecipe.kind === "wings"
          ? ` (${tierStar}★)`
          : craftRecipe.kind === "gold_shots"
            ? ` ×${craftRecipe.yield * curB}`
            : craftRecipe.kind === "quiver_refill"
              ? ` (+${craftRecipe.yield})`
              : craftRecipe.outputId === "back-quiver-0"
                ? " (200 Arrows)"
                : "";
    titleEl.innerHTML = `<img src="${headIcon}" alt=""><span>${headName}${headSuffix}</span>`;

    // Star-tier buttons (Arrows & Wings)
    if (craftRecipe.kind === "arrows" && craftRecipe.tierInputs) {
      tiersEl.hidden = false;
      tiersEl.innerHTML = "";
      for (let i = 0; i < craftRecipe.tierInputs.length; i++) {
        const ti = craftRecipe.tierInputs[i];
        const def = LOOT[ti.id];
        const have = bag.count(ti.id) + (ti.altId ? bag.count(ti.altId) : 0);
        const b = document.createElement("button");
        b.type = "button";
        b.className = `cr-tier${ti.star === tierStar ? " active" : ""}${have <= 0 ? " empty" : ""}`;
        b.innerHTML = `<img src="${def?.icon ?? ""}" alt=""><span style="color:${STAR_COLORS[ti.star]}">${ti.star}★ (${have})</span>`;
        b.onclick = () => {
          tierStar = ti.star;
          batch = 1;
          resultHtml = "";
          clampCraftBatch();
          sfx.play("ui_click", 0.55);
          render();
        };
        tiersEl.appendChild(b);
      }
    } else if (craftRecipe.kind === "wings" && craftRecipe.wingPrefix) {
      tiersEl.hidden = false;
      tiersEl.innerHTML = "";
      for (let s = 0 as 0 | 1 | 2 | 3; s <= 3; s = (s + 1) as 0 | 1 | 2 | 3) {
        const wItem = ITEMS[`${craftRecipe.wingPrefix}-${s}`];
        const okStar = maxCraftBatch(craftRecipe, s) > 0;
        const b = document.createElement("button");
        b.type = "button";
        b.className = `cr-tier${s === tierStar ? " active" : ""}${!okStar ? " empty" : ""}`;
        b.innerHTML = `<img src="${wItem?.icon ?? craftRecipe.icon}" alt=""><span style="color:${STAR_COLORS[s]}">${s}★${s >= 2 ? " ✦" : ""}</span>`;
        b.onclick = () => {
          tierStar = s;
          batch = 1;
          resultHtml = "";
          clampCraftBatch();
          sfx.play("ui_click", 0.55);
          render();
        };
        tiersEl.appendChild(b);
      }
    } else {
      tiersEl.hidden = true;
    }

    // Essential ingredients
    const inputs = craftInputsFor(craftRecipe, tierStar);
    ingsEl.innerHTML = "";
    let missingRefinable: RefineRecipe | null = null;
    for (let i = 0; i < inputs.length; i++) {
      const res = resolveCraftIng(inputs[i], curB);
      const def = LOOT[res.id];
      const span = document.createElement("span");
      span.className = `cr-ing ${res.ok ? "ok" : "miss"}`;
      span.innerHTML = `<img src="${def?.icon ?? ""}" alt=""><span>${res.have} / ${res.need}</span>`;
      ingsEl.appendChild(span);
      if (!res.ok && !missingRefinable) {
        const rr = findRefineRecipeForOutput(inputs[i].id);
        if (rr) missingRefinable = rr;
      }
    }

    // Tall 1-tap Refine Missing shortcut (remembers where to return!)
    if (missingRefinable) {
      const targetR = missingRefinable;
      const outDef = LOOT[targetR.outputId];
      jumpBtn.hidden = false;
      jumpBtn.innerHTML = `<img src="${outDef?.icon ?? ""}" alt="" style="width:20px;height:20px;image-rendering:pixelated"><span>Refine ${targetR.shortName} →</span>`;
      jumpBtn.onclick = () => {
        returnToCraft = craftRecipe;
        refineRecipe = targetR;
        refineBatch = 1;
        resultHtml = "";
        mode = "refine";
        clampRefineBatch();
        sfx.play("ui_click", 0.65);
        setView("work");
      };
    } else {
      jumpBtn.hidden = true;
    }

    if (blocked) {
      bannerEl.hidden = false;
      bannerEl.className = "cr-banner warn";
      bannerEl.textContent = blocked;
    } else if (resultHtml) {
      bannerEl.hidden = false;
      bannerEl.className = "cr-banner";
      bannerEl.innerHTML = resultHtml;
    } else {
      bannerEl.hidden = true;
    }

    batchWrap.hidden = craftRecipe.maxBatch <= 1 || maxB <= 1;
    bValEl.textContent = `×${curB}`;
    bDecBtn.disabled = curB <= 1;
    bIncBtn.disabled = curB >= maxB;

    goBtn.disabled = Boolean(blocked) || maxB <= 0;
    const actionWord = craftRecipe.requiresForge ? "FORGE" : "CRAFT";
    goBtn.textContent = `${actionWord}${curB > 1 ? ` ×${curB}` : ""}`;
  }

  function startRefineRound() {
    if (isBusy()) return;
    const blocked = refineStationBlockedReason(refineRecipe);
    if (blocked) {
      opts.toast(blocked, 1.6);
      return;
    }
    const maxB = maxAffordableRefineBatch(bag, refineRecipe, 5);
    const useB = Math.min(refineBatch, maxB);
    if (useB <= 0) return;
    const consumed = consumeRefineInputsWithGrade(bag, refineRecipe, useB);
    if (!consumed.ok) {
      refineConsumeInfo = null;
      return;
    }
    refineConsumeInfo = consumed;
    opts.onBagChanged();
    resultHtml = "";
    refineMG.start(refineRecipe, useB);
    render();
    opts.onLayout();
  }

  function startCraftRound() {
    if (isBusy()) return;
    const blocked = craftStationBlockedReason(craftRecipe);
    if (blocked) {
      opts.toast(blocked, 1.6);
      return;
    }
    const maxB = maxCraftBatch(craftRecipe, tierStar);
    roundBatch = Math.min(batch, maxB);
    if (roundBatch <= 0) return;
    const inputs = craftInputsFor(craftRecipe, tierStar);
    for (let i = 0; i < inputs.length; i++) {
      if (!resolveCraftIng(inputs[i], roundBatch).ok) return;
    }
    for (let i = 0; i < inputs.length; i++) {
      const res = resolveCraftIng(inputs[i], roundBatch);
      consumeCraftMat(res.id, res.need);
    }
    opts.onBagChanged();

    playingCraft = true;
    t = 0;
    marks = [];
    resultHtml = "";
    for (const n of Array.from(benchEl.querySelectorAll(".craft-mark,.craft-pop-txt,.craft-flash"))) n.remove();

    const isArrow = craftRecipe.kind === "arrows";
    const isWing = craftRecipe.kind === "wings";
    const baseMarks = isArrow || isWing ? ARROW_MARKS[tierStar] : craftRecipe.marks;
    const totalMarks = baseMarks + (roundBatch - 1);
    const ringDur = isArrow || isWing ? ARROW_RINGS[tierStar] : craftRecipe.ring;
    const [gMin, gMax] = isArrow || isWing ? ARROW_GAPS[tierStar] : craftRecipe.gap;
    const parts = isArrow ? ARROW_PARTS : GENERIC_PARTS;

    let spawnT = COUNTDOWN;
    for (let i = 0; i < totalMarks; i++) {
      const part = parts[i % parts.length];
      const x = part.x0 + Math.random() * (part.x1 - part.x0);
      const y = 32 + Math.random() * 36;
      marks.push({ part, x, y, spawnAt: spawnT, dur: ringDur, el: null, ringEl: null, result: null });
      spawnT += gMin + Math.random() * (gMax - gMin);
    }
    sfx.play("ui_click", 0.72);
    render();
    opts.onLayout();
  }

  function floatText(x: number, y: number, txt: string, color: string) {
    const s = document.createElement("span");
    s.className = "craft-pop-txt";
    s.textContent = txt;
    s.style.left = `${x}%`;
    s.style.top = `${y}%`;
    s.style.color = color;
    benchEl.appendChild(s);
    window.setTimeout(() => s.remove(), 580);
  }

  function flash(x: number, y: number, color: string) {
    const f = document.createElement("span");
    f.className = "craft-flash";
    f.style.left = `${x}%`;
    f.style.top = `${y}%`;
    f.style.background = `radial-gradient(circle,${color} 0 30%,transparent 70%)`;
    benchEl.appendChild(f);
    window.setTimeout(() => f.remove(), 360);
  }

  function resolveMark(m: Mark, q: TapQuality, label?: string) {
    if (m.result) return;
    m.result = q;
    m.el?.remove();
    m.el = null;
    const color = q === "perfect" ? "#ffe26b" : q === "good" ? "#9fe07a" : "#ff8672";
    floatText(m.x, m.y - 4, label ?? q.toUpperCase(), color);
    if (q !== "miss") flash(m.x, m.y, q === "perfect" ? "#fff6c8" : "#d9f5c0");
    sfx.playCraftTap(q, m.part.key);
  }

  function evaluateAndResolveMark(m: Mark) {
    if (m.result) return;
    const p = (t - m.spawnAt) / m.dur;
    if (p < GOOD_FROM) {
      resolveMark(m, "miss", "TOO EARLY");
    } else if (p < PERFECT_FROM || p > 1 + PERFECT_LATE_SEC / m.dur) {
      resolveMark(m, "good");
    } else {
      resolveMark(m, "perfect");
    }
  }

  function pickBestMarkAtPointer(clientX: number, clientY: number, fallbackMark?: Mark): Mark | null {
    const rect = benchEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return fallbackMark ?? null;
    let bestRipe: Mark | null = null;
    let bestRipeScore = -Infinity;
    let bestUnripe: Mark | null = null;
    let bestUnripeDist = 48;
    for (const cand of marks) {
      if (cand.result || !cand.el) continue;
      const cx = rect.left + (cand.x / 100) * rect.width;
      const cy = rect.top + (cand.y / 100) * rect.height;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      const p = (t - cand.spawnAt) / cand.dur;
      if (p >= GOOD_FROM && dist <= 56) {
        const alignScore = 100 - Math.abs(1 - p) * 45 - dist * 0.65;
        if (alignScore > bestRipeScore) {
          bestRipeScore = alignScore;
          bestRipe = cand;
        }
      } else if (dist <= bestUnripeDist) {
        bestUnripeDist = dist;
        bestUnripe = cand;
      }
    }
    if (bestRipe) return bestRipe;
    if (fallbackMark && !fallbackMark.result) return fallbackMark;
    return bestUnripe;
  }

  benchEl.addEventListener("pointerdown", e => {
    if (!playingCraft) return;
    const hit = pickBestMarkAtPointer(e.clientX, e.clientY);
    if (!hit) return;
    e.preventDefault();
    e.stopPropagation();
    evaluateAndResolveMark(hit);
  });

  function spawnMark(m: Mark) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "craft-mark";
    b.style.left = `${m.x}%`;
    b.style.top = `${m.y}%`;
    const ring = document.createElement("span");
    ring.className = "craft-ring";
    b.appendChild(ring);
    b.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      const best = pickBestMarkAtPointer(e.clientX, e.clientY, m) ?? m;
      evaluateAndResolveMark(best);
    });
    benchEl.appendChild(b);
    m.el = b;
    m.ringEl = ring;
  }

  function finishCraftRound() {
    playingCraft = false;
    goLockUntilMs = performance.now() + 480;
    setCount("");
    const totalMarks = marks.length;
    const misses = marks.filter(m => m.result === "miss").length;
    const perfects = marks.filter(m => m.result === "perfect").length;
    const allPerfect = totalMarks > 0 && perfects === totalMarks;
    const quality = qualityFromMarks(totalMarks, perfects, misses);
    const qualityMeta = withQuality(undefined, quality);
    marks = [];

    if (craftRecipe.kind === "arrows") {
      const baseQty = craftRecipe.yield * roundBatch;
      const bonusQty =
        misses === 0 ? roundBatch + (perfects >= Math.ceil(totalMarks * 0.6) ? roundBatch : 0) : 0;
      const qty = Math.max(0, baseQty - misses + bonusQty);
      const outId = `ammo-arrow-${tierStar}`;
      if (qty <= 0) {
        resultHtml = `<span style="color:#ff8672">Ruined! Arrows snapped.</span>`;
        sfx.playCookOutcome("burn");
      } else {
        const { added, spilled } = bag.addOrSpill(outId, qty, opts.onOverflowDrop, qualityMeta);
        const def = LOOT[outId];
        const nameCol = allPerfect ? "#ffd95e" : STAR_COLORS[tierStar];
        const bonusTag = bonusQty > 0 ? ` <span style="color:#9ef28d">(+${bonusQty})</span>` : "";
        resultHtml = `<img src="${def.icon}" alt=""><span style="color:${nameCol}">+${qty} ${def.name}</span>${bonusTag}${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag)</span>` : ""}`;
        if (spilled > 0) opts.toast(`Bag Full · +${spilled} Ground`, 1.7, def.icon);
        sfx.playCraftFinish(allPerfect);
      }
    } else if (craftRecipe.kind === "quiver_refill") {
      const addQty = allPerfect ? (craftRecipe.perfectYield ?? 125) : Math.max(50, craftRecipe.yield - misses * 12);
      const added = opts.onApplyQuiverRefill(addQty, quality);
      resultHtml = `<img src="${craftRecipe.icon}" alt=""><span style="color:${allPerfect ? "#ffd95e" : "#b8f397"}">${added > 0 ? `Quiver +${added} Arrows!` : "Arrows crafted into Bag"}</span>`;
      sfx.playCraftFinish(allPerfect);
    } else if (craftRecipe.kind === "gold_shots") {
      if (craftRecipe.id === "craft-dragonfly-lure") {
        const outId = allPerfect
          ? "loot-bait-dragonfly-lg"
          : perfects >= 1
            ? "loot-bait-dragonfly"
            : "loot-bait-dragonfly-sm";
        const per = allPerfect ? (craftRecipe.perfectYield ?? 2) : Math.max(1, craftRecipe.yield - misses);
        const qty = per * roundBatch;
        const lureDef = LOOT[outId];
        const { added, spilled } = bag.addOrSpill(outId, qty, opts.onOverflowDrop, qualityMeta);
        const ico = lureDef?.icon ?? craftRecipe.icon;
        resultHtml = `<img src="${ico}" alt=""><span style="color:${allPerfect ? "#ffd95e" : "#eef6dc"}">+${qty} ${lureDef?.name ?? "Dragonfly Lure"}${allPerfect ? " (Master!)" : ""}</span>${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag)</span>` : ""}`;
        if (spilled > 0) opts.toast(`Bag Full · +${spilled} Ground`, 1.7, ico);
        sfx.playCraftFinish(allPerfect);
      } else {
        const per = allPerfect ? (craftRecipe.perfectYield ?? 13) : Math.max(6, craftRecipe.yield - misses * 2);
        const qty = per * roundBatch;
        const { added, spilled } = bag.addOrSpill("loot-gold-shot", qty, opts.onOverflowDrop, qualityMeta);
        resultHtml = `<img src="${craftRecipe.icon}" alt=""><span style="color:#ffd95e">+${qty} Gold Shots${allPerfect ? " (Perfect!)" : ""}</span>${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag)</span>` : ""}`;
        if (spilled > 0) opts.toast(`Bag Full · +${spilled} Ground`, 1.7, craftRecipe.icon);
        sfx.playCraftFinish(allPerfect);
      }
    } else if (craftRecipe.kind === "wings" && craftRecipe.wingPrefix) {
      const outId = `${craftRecipe.wingPrefix}-${tierStar}`;
      const wDef = ITEMS[outId];
      const meta = qualityMeta;
      const { added, spilled } = bag.addOrSpill(outId, 1, opts.onOverflowDrop, meta);
      const tag = "";
      const ico = wDef?.icon ?? craftRecipe.icon;
      resultHtml = `<img src="${ico}" alt=""><span style="color:${allPerfect ? "#ffd95e" : STAR_COLORS[tierStar]}">${wDef?.name ?? craftRecipe.name} (${tierStar}★)${tag}</span>${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag)</span>` : ""}`;
      if (spilled > 0) opts.toast(`Bag Full · Dropped ${wDef?.name ?? craftRecipe.name}`, 1.7, ico);
      sfx.playCraftFinish(allPerfect);
    } else if (craftRecipe.outputId) {
      const outId = craftRecipe.outputId;
      let meta: Record<string, unknown> | undefined = qualityMeta;
      if (outId === "back-quiver-0") {
        meta = {
          ...(meta ?? {}),
          quiverQty: allPerfect ? 240 : 200,
          quiverArrowId: "ammo-arrow-0",
        };
      }
      const { added, spilled } = bag.addOrSpill(outId, 1, opts.onOverflowDrop, meta);
      const tag =
        outId === "back-quiver-0"
          ? allPerfect
            ? " (240 Arrows!)"
            : " (200 Arrows)"
          : allPerfect
            ? ""
            : "";
      resultHtml = `<img src="${craftRecipe.icon}" alt=""><span style="color:${allPerfect ? "#ffd95e" : "#eef6dc"}">${craftRecipe.name}${tag}</span>${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag)</span>` : ""}`;
      if (spilled > 0) opts.toast(`Bag Full · Dropped ${craftRecipe.name}`, 1.7, craftRecipe.icon);
      sfx.playCraftFinish(allPerfect);
    }

    if (!resultHtml.includes("Ruined!")) resultHtml += ` <span style="color:${QUALITY_COLORS[quality-1]}">${qualityName(quality)}</span>`;
    opts.onBagChanged();
    pickDefaultArrowTier();
    clampCraftBatch();
    render();
    opts.onLayout();
  }

  goCraftHomeBtn.onclick = () => {
    mode = "craft";
    returnToCraft = null;
    resultHtml = "";
    sfx.play("ui_click", 0.6);
    setView("pick");
  };
  goRefineHomeBtn.onclick = () => {
    mode = "refine";
    returnToCraft = null;
    resultHtml = "";
    sfx.play("ui_click", 0.6);
    setView("pick");
  };
  backBtn.onclick = () => {
    if (isBusy()) return;
    sfx.play("ui_click", 0.55);
    resultHtml = "";
    if (view === "work") {
      if (returnToCraft) {
        craftRecipe = returnToCraft;
        returnToCraft = null;
        mode = "craft";
        pickDefaultArrowTier();
        clampCraftBatch();
        setView("work");
      } else {
        setView("pick");
      }
    } else if (view === "pick") {
      setView("home");
    }
  };
  bDecBtn.onclick = () => {
    if (isBusy()) return;
    if (mode === "refine") refineBatch = Math.max(1, refineBatch - 1);
    else batch = Math.max(1, batch - 1);
    sfx.play("ui_click", 0.5);
    render();
  };
  bIncBtn.onclick = () => {
    if (isBusy()) return;
    if (mode === "refine") {
      refineBatch = Math.min(Math.max(1, maxAffordableRefineBatch(bag, refineRecipe, 5)), refineBatch + 1);
    } else {
      batch = Math.min(Math.max(1, maxCraftBatch(craftRecipe, tierStar)), batch + 1);
    }
    sfx.play("ui_click", 0.5);
    render();
  };
  goBtn.onclick = () => {
    if (isBusy() || performance.now() < goLockUntilMs) return;
    if (mode === "refine") startRefineRound();
    else startCraftRound();
  };
  closeBtn.onclick = () => {
    sfx.play("ui_click", 0.55);
    close();
  };

  function tick(dt: number) {
    if (dt <= 0) return;
    if (refineMG.isBusy()) {
      refineMG.tick(dt);
      return;
    }
    if (!playingCraft) return;
    t += dt;
    setCount(t < COUNTDOWN ? String(3 - Math.floor((t / COUNTDOWN) * 3)) : t < COUNTDOWN + 0.38 ? "GO!" : "");
    for (const m of marks) {
      if (m.result) continue;
      if (!m.el && t >= m.spawnAt) spawnMark(m);
      if (!m.el || !m.ringEl) continue;
      const p = (t - m.spawnAt) / m.dur;
      if (p > 1 + LATE_GRACE / m.dur) {
        resolveMark(m, "miss");
        continue;
      }
      const sc = 1 + Math.max(0, 1 - p) * 1.4;
      m.ringEl.style.transform = `scale(${sc.toFixed(3)})`;
      m.ringEl.style.borderColor = p >= PERFECT_FROM ? "#ffe26b" : p >= GOOD_FROM ? "#bff09a" : "#ffffff";
    }
    if (marks.length && marks.every(m => m.result)) finishCraftRound();
  }

  function open() {
    el.hidden = false;
    sfx.preloadCraftSfx();
    view = "home";
    returnToCraft = null;
    resultHtml = "";
    render();
    opts.onLayout();
  }

  function close() {
    if (playingCraft) {
      for (const m of marks) if (!m.result) resolveMark(m, "miss");
      finishCraftRound();
    }
    if (refineMG.isBusy()) {
      refineMG.cancel();
    }
    el.hidden = true;
    el.classList.remove("in-arena", "view-home", "view-pick", "view-work", "view-refine");
    setCount("");
    for (const node of Array.from(benchEl.querySelectorAll(".craft-mark,.craft-pop-txt,.craft-flash"))) node.remove();
    opts.onLayout();
  }

  return {
    el,
    open,
    close,
    refresh: () => {
      if (!el.hidden && !isBusy()) render();
    },
    isOpen: () => !el.hidden,
    isBusy,
    tick,
  };
}
