import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { scene } from "./world";

export type EquipSlot =
  | "head"
  | "shoulders"
  | "chest"
  | "gloves"
  | "weapon1"
  | "wings"
  | "back"
  | "pants"
  | "boots"
  | "weapon2";

export const LEFT_SLOTS: readonly { slot: EquipSlot; label: string }[] = [
  { slot: "head", label: "head" },
  { slot: "shoulders", label: "shld" },
  { slot: "chest", label: "chest" },
  { slot: "gloves", label: "gloves" },
  { slot: "weapon1", label: "W1" },
];

export const RIGHT_SLOTS: readonly { slot: EquipSlot; label: string }[] = [
  { slot: "wings", label: "wings" },
  { slot: "back", label: "back" },
  { slot: "pants", label: "pants" },
  { slot: "boots", label: "boots" },
  { slot: "weapon2", label: "W2" },
];

export interface ItemStats {
  hp?: number;
  ep?: number;
  power?: number;
  speed?: number;
  energy?: number;
  luck?: number;
}

export const DEFAULT_BAG_CAPACITY = 200;

export type ShopCategory = "weapon" | "armor" | "misc";
export type ItemMaterial = "cloth" | "leather" | "metal" | "rusty-metal" | "wood";

export interface ItemDef {
  id: string;
  name: string;
  slot: EquipSlot;
  category: ShopCategory;
  grade: "cloth" | "leather" | "metal";
  /** Physical material + condition used to pick matching scraps when destroyed on death */
  material: ItemMaterial;
  star: 0 | 1 | 2 | 3;
  nextId?: string;
  stats: ItemStats;
  /** Buy price in gold inside the Shop UI */
  price: number;
  /** Sell value in gold when dragged to the Sell Area */
  sellPrice: number;
  /** 1920x768 transparent layer sheet matching game/human-combat.png */
  sheet?: string;
  /** Optional 32x32 PixelLab icon URL; falls back to prototype icon */
  icon?: string;
  /** Simple shape colors for prototype 32x32 icon rendering */
  palette: [string, string, string];
  /** Two-handed weapons (bows) occupy both hands: W1 holds the item, W2 stays locked. */
  twoHanded?: boolean;
}

export interface ChestDef {
  id: string;
  name: string;
  tier: "wooden" | "red" | "prismatic";
  price: number;
  sellPrice: number;
  frames: readonly string[];
}

const SPIN_DIRS = [
  "south", "south-west", "west", "north-west", "north", "north-east", "east", "south-east",
] as const;

const chestFrames = (uuid: string) =>
  SPIN_DIRS.map(d => `./meadow/woodland/${uuid}-${d}.png`);

export const CHESTS: Record<string, ChestDef> = {
  "chest-wooden": {
    id: "chest-wooden",
    name: "Wooden Chest",
    tier: "wooden",
    price: 8,
    sellPrice: 3,
    frames: chestFrames("e4b348b6-32e7-48cc-b773-e4761dda06b6"),
  },
  "chest-red": {
    id: "chest-red",
    name: "Red & Gold Chest",
    tier: "red",
    price: 18,
    sellPrice: 7,
    frames: chestFrames("42b0b671-4d02-437a-b2a2-768efad1376e"),
  },
  "chest-prismatic": {
    id: "chest-prismatic",
    name: "Prismatic Chest",
    tier: "prismatic",
    price: 36,
    sellPrice: 14,
    frames: chestFrames("df87103e-c960-469d-8979-6d941a690476"),
  },
};

export function isChest(id: string): boolean {
  return id in CHESTS;
}

export type HudArtifactKey = "goldShots" | "goldenPotion" | "rescueStrike";

export const ARTIFACT_ORDER: readonly { id: string; key: HudArtifactKey }[] = [
  { id: "artifact-gold-shots", key: "goldShots" },
  { id: "artifact-golden-potion", key: "goldenPotion" },
  { id: "artifact-rescue-strike", key: "rescueStrike" },
];

export interface DiscoveryCtx {
  unlocked: Record<HudArtifactKey, boolean>;
  bag: readonly string[];
  groundIds?: readonly string[];
  kills?: number;
  grace?: number;
  /** Luck rare-find multiplier (>= 1.0) from Bot's Luck stat */
  luckMult?: number;
}

export interface LootDef {
  id: string;
  name: string;
  icon: string;
  price: number;
  sellPrice: number;
  star?: 0 | 1 | 2 | 3;
  isFood?: boolean;
  isDrink?: boolean;
  cookable?: boolean;
  cookedTiers?: readonly [string, string, string, string];
  healHp?: number;
  restoreEp?: number;
  speedBoostSec?: number;
  powerBoostSec?: number;
  isFuel?: boolean;
  isKindling?: boolean;
  unlockAbility?: HudArtifactKey;
  grantGrace?: number;
  tutorialTitle?: string;
  tutorialBody?: string;
  tutorialHint?: string;
  /** Arrow ammo star tier (stackable; consumed by bows, best star first). */
  arrowStar?: 0 | 1 | 2 | 3;
  /** Crafting material (feathers etc.), sorted with other materials. */
  isCraftMat?: boolean;
  description: string;
}

const ARROW_NAMES = ["Wooden Arrow", "Rusty Arrow", "Iron Arrow", "Masterwork Arrow"] as const;
/** Arrow damage bonus per arrow star (multiplier on bow hits). */
export const ARROW_DMG_MULT = [1, 1.1, 1.2, 1.35] as const;

function buildArrowLoot(): Record<string, LootDef> {
  const map: Record<string, LootDef> = {};
  for (const star of [0, 1, 2, 3] as const) {
    const id = `ammo-arrow-${star}`;
    map[id] = {
      id,
      name: ARROW_NAMES[star],
      icon: `./equipment/icons/ammo-arrow-${star}.png`,
      price: [2, 3, 5, 8][star],
      sellPrice: [1, 1, 2, 3][star],
      star,
      arrowStar: star,
      description: `Bow ammo · +${Math.round((ARROW_DMG_MULT[star] - 1) * 100)}% bow damage · Craft at Camp`,
    };
  }
  return map;
}

function buildCookedTiers(
  prefix: string,
  names: readonly string[],
  icons: readonly string[],
  heal: readonly number[],
  price: readonly number[],
  sell: readonly number[]
): Record<string, LootDef> {
  const map: Record<string, LootDef> = {};
  for (const star of [0, 1, 2, 3] as const) {
    const id = `${prefix}-${star}`;
    map[id] = {
      id,
      name: names[star],
      icon: icons[star],
      price: price[star],
      sellPrice: sell[star],
      star,
      isFood: true,
      healHp: heal[star],
      restoreEp: star === 3 ? 8 : undefined,
      description: `+${heal[star]} HP${star === 3 ? " · +8 EP" : ""} (${star}★)`,
    };
  }
  return map;
}

/** All arrow ids, best star first. */
export const ARROW_IDS_BEST_FIRST = ["ammo-arrow-3", "ammo-arrow-2", "ammo-arrow-1", "ammo-arrow-0"] as const;

export function isArrow(id: string): boolean {
  return LOOT[id]?.arrowStar !== undefined;
}

export function countArrows(bag: readonly string[]): number {
  let n = 0;
  for (const id of bag) if (isArrow(id)) n++;
  return n;
}

/** Highest-star arrow id in bag, or null when out of arrows. */
export function bestArrowId(bag: readonly string[]): string | null {
  for (const id of ARROW_IDS_BEST_FIRST) if (bag.includes(id)) return id;
  return null;
}

export function isBow(weaponId?: string): boolean {
  return Boolean(weaponId && ITEMS[weaponId]?.twoHanded && weaponId.startsWith("weapon-bow"));
}

/** Stop-to-shoot timings: higher bow stars aim and draw faster (AttackSpeed scales the whole cycle in main.ts). */
export function getBowTiming(weaponId?: string): { aim: number; draw: number; recover: number; range: number } {
  const star = (weaponId && ITEMS[weaponId]?.star) || 0;
  return {
    aim: 0.25 * (1 - 0.15 * star),
    draw: 0.45 * (1 - 0.1 * star),
    recover: 0.2,
    range: 122,
  };
}

export const LOOT: Record<string, LootDef> = {
  "artifact-gold-shots": {
    id: "artifact-gold-shots",
    name: "Gold Shots Relic",
    icon: "./hud/gold-shot.png",
    price: 60,
    sellPrice: 22,
    unlockAbility: "goldShots",
    tutorialTitle: "GOLD SHOTS UNLOCKED",
    tutorialBody: "Toggle Gold Shots on your lower HUD to deal 2× attack damage at a small gold cost per hit.",
    tutorialHint: "Switch it ON for tough fights and OFF when saving gold.",
    description: "HUD Artifact · Tap in bag to permanently unlock Gold Shots on this Bot",
  },
  "artifact-golden-potion": {
    id: "artifact-golden-potion",
    name: "Golden Flask",
    icon: "./hud/golden-potion.png",
    price: 75,
    sellPrice: 28,
    unlockAbility: "goldenPotion",
    tutorialTitle: "GOLDEN POTION UNLOCKED",
    tutorialBody: "Tap Golden Potion on your lower HUD to instantly restore 55% HP & EP using gold.",
    tutorialHint: "Keep some gold in reserve as an instant emergency heal.",
    description: "HUD Artifact · Tap in bag to permanently unlock Golden Potion on this Bot",
  },
  "artifact-rescue-strike": {
    id: "artifact-rescue-strike",
    name: "Divine Rescue Seal",
    icon: "./hud/rescue-strike.png",
    price: 90,
    sellPrice: 34,
    unlockAbility: "rescueStrike",
    tutorialTitle: "DIVINE RESCUE UNLOCKED",
    tutorialBody: "Tap Divine Rescue on your lower HUD to spend 1 Grace and smite every enemy on screen.",
    tutorialHint: "Usable once per stretch — all loot drops stay untouched!",
    description: "HUD Artifact · Tap in bag to permanently unlock Divine Rescue on this Bot",
  },
  "loot-grace-feather": {
    id: "loot-grace-feather",
    name: "Grace Feather",
    icon: "./hud/grace-feather.png",
    price: 65,
    sellPrice: 22,
    grantGrace: 1,
    tutorialTitle: "GRACE GAINED",
    tutorialBody: "Each Grace is an extra life — at 0 HP it revives your Bot automatically in crimson light.",
    tutorialHint: "Once you unlock the Divine Rescue Seal artifact, Grace can also smite all enemies on screen.",
    description: "Stackable · Tap in bag for +1 Grace (extra life; also fuels Divine Rescue once unlocked)",
  },
  "loot-firewood": {
    id: "loot-firewood",
    name: "Firewood",
    icon: "./equipment/icons/loot-firewood.png",
    price: 5,
    sellPrice: 2,
    isFuel: true,
    description: "Campfire wood (use 1–3 with Kindling to light or stoke a campfire)",
  },
  "loot-dry-grass": {
    id: "loot-dry-grass",
    name: "Dry Grass",
    icon: "./equipment/icons/loot-dry-grass.png",
    price: 3,
    sellPrice: 1,
    isKindling: true,
    description: "Dry kindling bundle (pair with Firewood to light a cold campfire)",
  },
  "loot-scraps": {
    id: "loot-scraps",
    name: "Linen Rag Scraps",
    icon: "./equipment/icons/loot-scraps.png",
    price: 6,
    sellPrice: 3,
    isKindling: true,
    description: "Frayed linen rags · Kindling for campfires (Sell 3G)",
  },
  "loot-scraps-2": {
    id: "loot-scraps-2",
    name: "Bound Cloth Scraps",
    icon: "./equipment/icons/loot-scraps-2.png",
    price: 6,
    sellPrice: 3,
    isKindling: true,
    description: "Shredded wool cloth strips · Kindling for campfires (Sell 3G)",
  },
  "loot-scraps-3": {
    id: "loot-scraps-3",
    name: "Burlap Rag Scraps",
    icon: "./equipment/icons/loot-scraps-3.png",
    price: 6,
    sellPrice: 3,
    isKindling: true,
    description: "Tattered burlap patches · Kindling for campfires (Sell 3G)",
  },
  "loot-metal-scraps": {
    id: "loot-metal-scraps",
    name: "Metal Scraps",
    icon: "./equipment/icons/loot-metal-scraps.png",
    price: 8,
    sellPrice: 4,
    description: "Bent forged iron & steel shards · Raw material (Sell 4G)",
  },
  "loot-rusty-scraps": {
    id: "loot-rusty-scraps",
    name: "Rusty Metal Scraps",
    icon: "./equipment/icons/loot-rusty-scraps.png",
    price: 5,
    sellPrice: 2,
    description: "Corroded rusty iron shards · Raw material (Sell 2G)",
  },
  "loot-leather-scraps": {
    id: "loot-leather-scraps",
    name: "Leather Scraps",
    icon: "./equipment/icons/loot-leather-scraps.png",
    price: 7,
    sellPrice: 3,
    description: "Torn stitched hide strips · Raw material (Sell 3G)",
  },
  "loot-wood-scraps": {
    id: "loot-wood-scraps",
    name: "Wood Scraps",
    icon: "./equipment/icons/loot-wood-scraps.png",
    price: 5,
    sellPrice: 2,
    isKindling: true,
    description: "Splintered weapon wood · Kindling for campfires (Sell 2G)",
  },
  "loot-slime-gel": {
    id: "loot-slime-gel",
    name: "Slime Gel",
    icon: "./equipment/icons/loot-slime-gel.png",
    price: 12,
    sellPrice: 5,
    isDrink: true,
    restoreEp: 25,
    speedBoostSec: 600,
    description: "+25 EP · 10m Haste",
  },
  "loot-wolf-meat": {
    id: "loot-wolf-meat",
    name: "Raw Wolf Meat",
    icon: "./equipment/icons/loot-wolf-meat.png",
    price: 12,
    sellPrice: 5,
    isFood: true,
    cookable: true,
    healHp: 30,
    cookedTiers: ["loot-wolf-cooked-0", "loot-wolf-cooked-1", "loot-wolf-cooked-2", "loot-wolf-cooked-3"],
    description: "+30 HP raw · Cook at Camp for 0★–3★ Steak",
  },
  "loot-wolf-cooked-0": {
    id: "loot-wolf-cooked-0",
    name: "Lukewarm Wolf Strip",
    icon: "./equipment/icons/food-roast-1.png",
    price: 13,
    sellPrice: 5,
    star: 0,
    isFood: true,
    healHp: 42,
    description: "+42 HP (0★ Undercooked Strip)",
  },
  "loot-wolf-cooked-1": {
    id: "loot-wolf-cooked-1",
    name: "Charred Wolf Steak",
    icon: "./equipment/icons/food-roast-1.png",
    price: 15,
    sellPrice: 6,
    star: 1,
    isFood: true,
    healHp: 55,
    description: "+55 HP (1★ Campfire Roast)",
  },
  "loot-wolf-cooked-2": {
    id: "loot-wolf-cooked-2",
    name: "Savory Wolf Steak",
    icon: "./equipment/icons/food-roast-2.png",
    price: 22,
    sellPrice: 10,
    star: 2,
    isFood: true,
    healHp: 85,
    description: "+85 HP (2★ Seared Steak)",
  },
  "loot-wolf-cooked-3": {
    id: "loot-wolf-cooked-3",
    name: "Golden Wolf Feast",
    icon: "./equipment/icons/food-roast-3.png",
    price: 34,
    sellPrice: 16,
    star: 3,
    isFood: true,
    healHp: 120,
    restoreEp: 10,
    description: "+120 HP · +10 EP (3★ Master Roast)",
  },
  "loot-bear-fur": {
    id: "loot-bear-fur",
    name: "Bear Fur",
    icon: "./equipment/icons/loot-bear-fur.png",
    price: 48,
    sellPrice: 24,
    description: "Prized thick bear pelt (Sell 24G)",
  },
  "loot-cow-milk": {
    id: "loot-cow-milk",
    name: "Fresh Milk",
    icon: "./equipment/icons/loot-cow-milk.png",
    price: 14,
    sellPrice: 6,
    isDrink: true,
    restoreEp: 42,
    description: "+42 EP / Mana",
  },
  "loot-pork-chop": {
    id: "loot-pork-chop",
    name: "Raw Pork Chop",
    icon: "./equipment/icons/loot-pork-chop.png",
    price: 12,
    sellPrice: 5,
    isFood: true,
    cookable: true,
    healHp: 35,
    cookedTiers: ["loot-pork-cooked-0", "loot-pork-cooked-1", "loot-pork-cooked-2", "loot-pork-cooked-3"],
    description: "+35 HP raw · Cook at Camp for 0★–3★ Roast",
  },
  "loot-pork-cooked-0": {
    id: "loot-pork-cooked-0",
    name: "Lukewarm Pork Chop",
    icon: "./equipment/icons/food-roast-1.png",
    price: 14,
    sellPrice: 6,
    star: 0,
    isFood: true,
    healHp: 48,
    description: "+48 HP (0★ Undercooked Chop)",
  },
  "loot-pork-cooked-1": {
    id: "loot-pork-cooked-1",
    name: "Charred Pork Chop",
    icon: "./equipment/icons/food-roast-1.png",
    price: 16,
    sellPrice: 7,
    star: 1,
    isFood: true,
    healHp: 65,
    description: "+65 HP (1★ Campfire Roast)",
  },
  "loot-pork-cooked-2": {
    id: "loot-pork-cooked-2",
    name: "Savory Pork Chop",
    icon: "./equipment/icons/food-roast-2.png",
    price: 25,
    sellPrice: 11,
    star: 2,
    isFood: true,
    healHp: 100,
    description: "+100 HP (2★ Seared Chop)",
  },
  "loot-pork-cooked-3": {
    id: "loot-pork-cooked-3",
    name: "Golden Feast Chop",
    icon: "./equipment/icons/food-roast-3.png",
    price: 38,
    sellPrice: 18,
    star: 3,
    isFood: true,
    healHp: 145,
    restoreEp: 10,
    description: "+145 HP · +10 EP (3★ Master Roast)",
  },
  "loot-boar-tusk": {
    id: "loot-boar-tusk",
    name: "Boar Tusk",
    icon: "./equipment/icons/loot-boar-tusk.png",
    price: 24,
    sellPrice: 11,
    powerBoostSec: 600,
    description: "+5 PWR (10m) · Sell 11G",
  },
  "loot-spider-silk": {
    id: "loot-spider-silk",
    name: "Spider Silk",
    icon: "./equipment/icons/loot-spider-silk.png",
    price: 22,
    sellPrice: 10,
    healHp: 20,
    restoreEp: 20,
    description: "+20 HP · +20 EP · Sell 10G",
  },
  "loot-feather": {
    id: "loot-feather",
    name: "Feather",
    icon: "./equipment/icons/loot-feather.png",
    price: 3,
    sellPrice: 1,
    isCraftMat: true,
    description: "Plain bird feather · Arrow fletching (4 per bundle) · Sell 1G",
  },
  ...buildArrowLoot(),
  "loot-raw-chicken": {
    id: "loot-raw-chicken",
    name: "Raw Chicken",
    icon: "./equipment/icons/loot-raw-chicken.png",
    price: 10,
    sellPrice: 4,
    isFood: true,
    cookable: true,
    healHp: 26,
    cookedTiers: ["loot-chicken-cooked-0", "loot-chicken-cooked-1", "loot-chicken-cooked-2", "loot-chicken-cooked-3"],
    description: "+26 HP raw · Cook at Camp for 0★–3★ Roast Chicken",
  },
  ...buildCookedTiers("loot-chicken-cooked", ["Lukewarm Chicken", "Charred Chicken", "Savory Roast Chicken", "Golden Roast Chicken"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [38, 52, 80, 112], [12, 14, 21, 32], [5, 6, 9, 15]),
  "loot-egg": {
    id: "loot-egg",
    name: "Egg",
    icon: "./equipment/icons/loot-egg.png",
    price: 6,
    sellPrice: 2,
    isFood: true,
    cookable: true,
    healHp: 12,
    cookedTiers: ["loot-scrambled-0", "loot-scrambled-1", "loot-scrambled-2", "loot-scrambled-3"],
    description: "+12 HP raw · Cook at Camp for 0★–3★ Scrambled Eggs",
  },
  ...buildCookedTiers("loot-scrambled", ["Runny Scrambled Eggs", "Scrambled Eggs", "Fluffy Scrambled Eggs", "Golden Scrambled Eggs"],
    ["./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png"],
    [20, 28, 42, 60], [7, 8, 12, 18], [3, 3, 5, 8]),
  "loot-shroom-cap": {
    id: "loot-shroom-cap",
    name: "Glowing Shroom Cap",
    icon: "./equipment/icons/loot-shroom-cap.png",
    price: 30,
    sellPrice: 14,
    powerBoostSec: 600,
    speedBoostSec: 600,
    description: "10m Frenzy (+5 PWR & Haste)",
  },
};

export function isLoot(id: string): boolean {
  return id in LOOT;
}

/** Whether `id` can burn as campfire wood fuel (Firewood bundles). */
export function isCampFuel(id: string): boolean {
  return Boolean(LOOT[id]?.isFuel);
}

/** Whether `id` can serve as campfire kindling (Dry Grass, Battle Scraps). */
export function isCampKindling(id: string): boolean {
  return Boolean(LOOT[id]?.isKindling);
}

/** Resolve the icon URL for any gear, loot, or chest ID. */
export function getItemIcon(id: string): string | undefined {
  return ITEMS[id]?.icon ?? LOOT[id]?.icon ?? CHESTS[id]?.frames[0];
}

const ARMOR_SLOT_ORDER: Partial<Record<EquipSlot, number>> = {
  head: 0,
  shoulders: 1,
  chest: 2,
  gloves: 3,
  pants: 4,
  boots: 5,
  back: 6,
  wings: 7,
};

const CHEST_SORT_RANK: Record<string, number> = {
  "chest-prismatic": 0,
  "chest-red": 1,
  "chest-wooden": 2,
};

function bagSortTuple(id: string): [number, number, number, string] {
  const loot = LOOT[id];
  if (loot) {
    if (loot.unlockAbility) return [0, 0, 0, loot.name];
    if (loot.arrowStar !== undefined) return [3, 0, -loot.arrowStar, loot.name];
    if (loot.grantGrace) return [1, 0, 0, loot.name];
    if (loot.isFood && !loot.cookable) return [5, 0, -(loot.healHp ?? 0), loot.name];
    if (loot.isDrink) return [5, 1, -(loot.restoreEp ?? 0), loot.name];
    if (loot.isFood && loot.cookable) return [5, 2, -(loot.healHp ?? 0), loot.name];
    if (loot.isFuel) return [6, 0, 0, loot.name];
    if (loot.isKindling) return [6, 1, 0, loot.name];
    if (loot.isCraftMat) return [7, -1, 0, loot.name];
    if (loot.powerBoostSec || loot.speedBoostSec || loot.healHp || loot.restoreEp) {
      return [5, 3, -loot.sellPrice, loot.name];
    }
    return [7, 0, -loot.sellPrice, loot.name];
  }
  if (CHESTS[id]) {
    return [2, CHEST_SORT_RANK[id] ?? 3, 0, CHESTS[id].name];
  }
  const item = ITEMS[id];
  if (item) {
    if (item.category === "weapon") {
      return [3, -10 - item.star, -item.price, item.name];
    }
    return [4, ARMOR_SLOT_ORDER[item.slot] ?? 9, -item.star, item.name];
  }
  return [9, 0, 0, id];
}

/** Auto-sort bag in-place by item type: Relics -> Grace -> Chests -> Weapons -> Armor -> Food/Drinks -> Fuel/Kindling -> Loot. */
export function sortBag(bag: string[]): void {
  bag.sort((a, b) => {
    const ta = bagSortTuple(a);
    const tb = bagSortTuple(b);
    if (ta[0] !== tb[0]) return ta[0] - tb[0];
    if (ta[1] !== tb[1]) return ta[1] - tb[1];
    if (ta[2] !== tb[2]) return ta[2] - tb[2];
    return ta[3].localeCompare(tb[3]);
  });
}

/** Everything in the inventory stacks except gear/equipment (ITEMS). */
export function isStackableItem(id: string): boolean {
  return isLoot(id) || isChest(id);
}

/** Count how many visual bag slots `bag` occupies (non-equipment stacks by id, gear is 1 per slot). */
export function countBagSlots(bag: readonly string[]): number {
  let slots = 0;
  const seenStacks = new Set<string>();
  for (let i = 0; i < bag.length; i++) {
    const id = bag[i];
    if (isStackableItem(id)) {
      if (!seenStacks.has(id)) {
        seenStacks.add(id);
        slots++;
      }
    } else {
      slots++;
    }
  }
  return slots;
}

/** Whether `itemId` can fit into `bag` within `maxSlots` visual slots. */
export function canAddToBag(bag: readonly string[], itemId: string, maxSlots = DEFAULT_BAG_CAPACITY): boolean {
  if (!ITEMS[itemId] && !isChest(itemId) && !isLoot(itemId)) return false;
  if (isStackableItem(itemId) && bag.includes(itemId)) return true;
  return countBagSlots(bag) < maxSlots;
}

export interface WeaponAbility {
  name: string;
  epCost: number;
  cooldown: number;
  kind: "strike" | "slam" | "flurry" | "cleave" | "volley" | "shot";
  damageMult: number;
  range: number;
  aoeRadius?: number;
  icon: string;
  description: string;
}

/** Bow regular attack shown in W2 while a two-handed bow is equipped. */
export const BOW_SHOT_ABILITY: WeaponAbility = {
  name: "Shot",
  epCost: 0,
  cooldown: 0,
  kind: "shot",
  damageMult: 1,
  range: 122,
  icon: "./equipment/icons/ammo-arrow-0.png",
  description: "Stop, aim, draw and release an arrow at the chosen or nearest foe",
};

export function getWeaponAbility(weaponId?: string): WeaponAbility | null {
  if (!weaponId || !ITEMS[weaponId]) return null;
  if (weaponId.startsWith("weapon-club") || weaponId.startsWith("weapon-hammer") || weaponId.startsWith("weapon-mace")) {
    return {
      name: "Crushing Blow",
      epCost: 60,
      cooldown: 6,
      kind: "slam",
      damageMult: 2.1,
      range: 36,
      aoeRadius: 48,
      icon: "./hud/ab-slam.png",
      description: "AoE slam hitting nearby enemies",
    };
  }
  if (weaponId.startsWith("weapon-shank")) {
    return {
      name: "Flurry Stab",
      epCost: 42,
      cooldown: 4,
      kind: "flurry",
      damageMult: 2.4,
      range: 30,
      icon: "./hud/ab-flurry.png",
      description: "Rapid burst + 3s haste",
    };
  }
  if (weaponId.startsWith("weapon-bow")) {
    return {
      name: "Piercing Shot",
      epCost: 48,
      cooldown: 4.5,
      kind: "volley",
      damageMult: 2.2,
      range: 155,
      icon: "./hud/ab-volley.png",
      description: "Piercing arrow hits every foe in a line · uses 1 arrow",
    };
  }
  return {
    name: "Whirlwind Cleave",
    epCost: 54,
    cooldown: 5,
    kind: "cleave",
    damageMult: 2.0,
    range: 36,
    aoeRadius: 46,
    icon: "./hud/ab-cleave.png",
    description: "Sweeping cleave around the Bot",
  };
}

const CLOTH_PALETTES: readonly [string, string, string][] = [
  ["#d8ccb2", "#b4a383", "#7d6d55"], // 0★ pale beige linen
  ["#c9ae84", "#9e8159", "#695237"], // 1★ tan linen
  ["#a87d52", "#7d5837", "#4f3620"], // 2★ medium brown sturdy cloth
  ["#8f6139", "#c4944d", "#452a16"], // 3★ dark brown heavy cloth + ochre trim
];

const CLOTH_PRICES = [6, 14, 28, 52] as const;
const CLOTH_SELL = [2, 5, 11, 22] as const;

interface ClothSlotSpec {
  key: "head" | "shoulders" | "chest" | "hands" | "pants" | "boots";
  slot: EquipSlot;
  names: readonly [string, string, string, string];
  stats: readonly [ItemStats, ItemStats, ItemStats, ItemStats];
}

const CLOTH_SPECS: readonly ClothSlotSpec[] = [
  {
    key: "head",
    slot: "head",
    names: ["Cloth Cap", "Cloth Helmet", "Thick Cloth Helmet", "Thick Padded Cloth Helmet"],
    stats: [
      { hp: 6, ep: 4 },
      { hp: 14, ep: 8 },
      { hp: 26, ep: 14, power: 1, luck: 1 },
      { hp: 46, ep: 24, power: 2, luck: 2 },
    ],
  },
  {
    key: "shoulders",
    slot: "shoulders",
    names: ["Cloth Covers", "Cloth Guards", "Thick Cloth Guards", "Thick Padded Cloth Guards"],
    stats: [
      { hp: 6, power: 1 },
      { hp: 14, ep: 4, power: 2 },
      { hp: 26, ep: 8, power: 3 },
      { hp: 44, ep: 14, power: 5 },
    ],
  },
  {
    key: "chest",
    slot: "chest",
    names: ["Cloth Shirt", "Cloth Tunic", "Thick Cloth Tunic", "Thick Padded Cloth Tunic"],
    stats: [
      { hp: 12, ep: 4 },
      { hp: 24, ep: 10 },
      { hp: 44, ep: 18, power: 1, energy: 1 },
      { hp: 76, ep: 30, power: 3, energy: 2 },
    ],
  },
  {
    key: "hands",
    slot: "gloves",
    names: ["Cloth Wraps", "Cloth Gloves", "Thick Cloth Gloves", "Thick Padded Cloth Gloves"],
    stats: [
      { hp: 5, speed: 1 },
      { hp: 10, ep: 4, speed: 2 },
      { hp: 20, ep: 8, power: 1, speed: 3 },
      { hp: 40, ep: 14, power: 2, speed: 5 },
    ],
  },
  {
    key: "pants",
    slot: "pants",
    names: ["Cloth Shorts", "Cloth Pants", "Thick Cloth Pants", "Thick Padded Cloth Pants"],
    stats: [
      { hp: 8, ep: 2 },
      { hp: 18, ep: 6, speed: 1 },
      { hp: 34, ep: 12, speed: 2 },
      { hp: 58, ep: 20, power: 1, speed: 3, luck: 1 },
    ],
  },
  {
    key: "boots",
    slot: "boots",
    names: ["Cloth Straps", "Cloth Shoes", "Thick Cloth Shoes", "Thick Padded Cloth Shoes"],
    stats: [
      { hp: 4, speed: 2 },
      { hp: 10, ep: 4, speed: 3 },
      { hp: 20, ep: 8, speed: 5 },
      { hp: 36, ep: 14, speed: 7 },
    ],
  },
];

function buildClothItems(): Record<string, ItemDef> {
  const map: Record<string, ItemDef> = {};
  for (const spec of CLOTH_SPECS) {
    for (const star of [0, 1, 2, 3] as const) {
      const id = `cloth-${spec.key}-${star}`;
      map[id] = {
        id,
        name: spec.names[star],
        slot: spec.slot,
        category: "armor",
        grade: "cloth",
        material: "cloth",
        star,
        nextId: star < 3 ? `cloth-${spec.key}-${star + 1}` : undefined,
        stats: spec.stats[star],
        price: CLOTH_PRICES[star],
        sellPrice: CLOTH_SELL[star],
        sheet: `./equipment/${id}.png`,
        icon: `./equipment/icons/${id}.png`,
        palette: CLOTH_PALETTES[star],
      };
    }
  }
  return map;
}

const WEAPON_ITEMS: Record<string, ItemDef> = {
  "weapon-club-0": {
    id: "weapon-club-0",
    name: "Wooden Club",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 0,
    nextId: "weapon-club-1",
    stats: { power: 4 },
    price: 9,
    sellPrice: 3,
    icon: "./equipment/icons/weapon-club.png",
    palette: ["#b38756", "#805a34", "#4a321b"],
  },
  "weapon-club-1": {
    id: "weapon-club-1",
    name: "Reinforced Club",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 1,
    stats: { power: 8, hp: 6 },
    price: 20,
    sellPrice: 8,
    icon: "./equipment/icons/weapon-club-1.png",
    palette: ["#c29460", "#7c5838", "#4d4640"],
  },
  "weapon-shank-0": {
    id: "weapon-shank-0",
    name: "Rusty Shank",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "rusty-metal",
    star: 0,
    nextId: "weapon-shank-1",
    stats: { power: 3, speed: 2 },
    price: 10,
    sellPrice: 4,
    icon: "./equipment/icons/weapon-shank.png",
    palette: ["#b8b5ab", "#7e786e", "#463c33"],
  },
  "weapon-shank-1": {
    id: "weapon-shank-1",
    name: "Iron Dagger",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "metal",
    star: 1,
    stats: { power: 7, speed: 3, luck: 1 },
    price: 22,
    sellPrice: 9,
    icon: "./equipment/icons/weapon-dagger.png",
    palette: ["#cfd4d8", "#8b9299", "#4f3a27"],
  },
  "weapon-bow-0": {
    id: "weapon-bow-0",
    name: "Short Bow",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 0,
    nextId: "weapon-bow-1",
    stats: { power: 4, ep: 6, speed: 2, luck: 1 },
    price: 12,
    sellPrice: 5,
    icon: "./equipment/icons/weapon-bow.png",
    palette: ["#b88d59", "#855d34", "#4a331d"],
    twoHanded: true,
  },
  "weapon-bow-1": {
    id: "weapon-bow-1",
    name: "Recurve Bow",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 1,
    nextId: "weapon-bow-2",
    stats: { power: 8, ep: 8, speed: 3, luck: 1 },
    price: 24,
    sellPrice: 10,
    icon: "./equipment/icons/weapon-bow-1.png",
    palette: ["#a8743f", "#6e4826", "#3b2614"],
    twoHanded: true,
  },
  "weapon-bow-2": {
    id: "weapon-bow-2",
    name: "Hunting Bow",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "wood",
    star: 2,
    nextId: "weapon-bow-3",
    stats: { power: 13, ep: 12, speed: 4, luck: 2 },
    price: 44,
    sellPrice: 18,
    icon: "./equipment/icons/weapon-bow-2.png",
    palette: ["#8a5a30", "#5a3a1c", "#2f1d0e"],
    twoHanded: true,
  },
  "weapon-bow-3": {
    id: "weapon-bow-3",
    name: "Reinforced Longbow",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "wood",
    star: 3,
    stats: { power: 19, ep: 16, speed: 5, luck: 3 },
    price: 78,
    sellPrice: 32,
    icon: "./equipment/icons/weapon-bow-3.png",
    palette: ["#6f4424", "#c49a4c", "#2a180b"],
    twoHanded: true,
  },
  "weapon-hammer-0": {
    id: "weapon-hammer-0",
    name: "Stone Hammer",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 0,
    stats: { power: 6, hp: 8 },
    price: 14,
    sellPrice: 6,
    icon: "./equipment/icons/weapon-hammer.png",
    palette: ["#b4b2a9", "#7c7a72", "#5a422b"],
  },
  "weapon-mace-0": {
    id: "weapon-mace-0",
    name: "Spiked Mace",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "metal",
    star: 1,
    stats: { power: 9, ep: 6 },
    price: 24,
    sellPrice: 10,
    icon: "./equipment/icons/weapon-mace.png",
    palette: ["#aeb2b8", "#6f737a", "#523a24"],
  },
  "weapon-axe-0": {
    id: "weapon-axe-0",
    name: "Iron Hatchet",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "metal",
    star: 0,
    stats: { power: 5, speed: 1 },
    price: 13,
    sellPrice: 5,
    icon: "./equipment/icons/weapon-axe.png",
    palette: ["#bfc3c7", "#7e848a", "#5b3e24"],
  },
  "weapon-sword-0": {
    id: "weapon-sword-0",
    name: "Shortsword",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "metal",
    star: 1,
    stats: { power: 8, speed: 2 },
    price: 23,
    sellPrice: 9,
    icon: "./equipment/icons/weapon-sword.png",
    palette: ["#d0d4d8", "#8f959c", "#6c4b27"],
  },
  "weapon-spear-0": {
    id: "weapon-spear-0",
    name: "Iron Trident",
    slot: "weapon1",
    category: "weapon",
    grade: "metal",
    material: "metal",
    star: 1,
    stats: { power: 10, ep: 8 },
    price: 28,
    sellPrice: 11,
    icon: "./equipment/icons/weapon-trident.png",
    palette: ["#cdd2d8", "#828a94", "#4b3826"],
  },
};

export const ITEMS: Record<string, ItemDef> = {
  ...buildClothItems(),
  ...WEAPON_ITEMS,
};

const CLOTH_KEYS = ["head", "shoulders", "chest", "hands", "pants", "boots"] as const;
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clothId = (star: 0 | 1 | 2 | 3) => `cloth-${pick(CLOTH_KEYS)}-${star}`;
const WEAPON_IDS = Object.keys(WEAPON_ITEMS);

/** Roll a random chest tier (tougher enemies have better odds). */
export function rollChestId(danger = 0): string {
  const r = Math.random();
  const prismatic = 0.06 + danger * 0.06;
  const red = 0.24 + danger * 0.14;
  if (r < prismatic) return "chest-prismatic";
  if (r < prismatic + red) return "chest-red";
  return "chest-wooden";
}

/** Pick an artifact not yet unlocked or held by this Bot (70% gentle tutorial order, 30% lucky surprise). */
export function pickDiscoverableArtifact(ctx?: DiscoveryCtx): string | null {
  if (!ctx) return null;
  const missing = ARTIFACT_ORDER.filter(
    a => !ctx.unlocked[a.key] && !ctx.bag.includes(a.id) && !(ctx.groundIds?.includes(a.id))
  );
  if (missing.length === 0) return null;
  if (Math.random() < 0.7) return missing[0].id;
  return pick(missing).id;
}

export type EnemyDropTier = "weak" | "mid" | "bandit" | "boss";

/** Roll a very rare artifact or Grace Feather drop from a defeated enemy (tiny lucky odds on weak wildlife, meaningful on toughest threats). */
export function rollEnemyDiscoveryDrop(tier: EnemyDropTier, ctx: DiscoveryCtx): string | null {
  const luckMult = Math.max(1, ctx?.luckMult ?? 1);
  const artifactChance =
    (tier === "boss" ? 0.15 : tier === "bandit" ? 0.06 : tier === "mid" ? 0.012 : 0.004) * luckMult;
  const art = pickDiscoverableArtifact(ctx);
  if (art && Math.random() < artifactChance) return art;

  const graceChance =
    (tier === "boss" ? 0.12 : tier === "bandit" ? 0.05 : tier === "mid" ? 0.012 : 0.005) * luckMult;
  if (Math.random() < graceChance) return "loot-grace-feather";
  return null;
}

/** Open a chest into zero, one, or several items (plus optional bonus gold, fuel/kindling, rare artifacts, and Grace). */
export function openChest(chestId: string, ctx?: DiscoveryCtx): { items: string[]; gold: number } {
  const chest = CHESTS[chestId];
  if (!chest) return { items: [], gold: 0 };
  const luckMult = Math.max(1, ctx?.luckMult ?? 1);
  // Higher Luck shifts the chest roll upward toward rarer outcomes (never exceeding 0.999).
  const luckBias = Math.min(0.18, (luckMult - 1) * 0.12);
  const r = Math.min(0.999, Math.random() + luckBias * (1 - Math.random()));
  let items: string[] = [];
  let gold = 0;
  if (chest.tier === "wooden") {
    if (r < 0.1) { items = []; gold = 0; }
    else if (r < 0.65) { items = [clothId(0)]; gold = 1; }
    else if (r < 0.85) { items = [clothId(1)]; gold = 2; }
    else if (r < 0.96) { items = [pick(WEAPON_IDS)]; gold = 2; }
    else { items = [r < 0.985 ? clothId(2) : clothId(3)]; gold = 3; }
    if (Math.random() < 0.48) items.push(Math.random() < 0.62 ? "loot-firewood" : "loot-dry-grass");
    if (Math.random() < 0.25) items.push("loot-feather", "loot-feather");
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.008 * luckMult) items.push(art);
    if (Math.random() < 0.008 * luckMult) items.push("loot-grace-feather");
    return { items, gold };
  }
  if (chest.tier === "red") {
    if (r < 0.4) { items = [clothId(1)]; gold = 3; }
    else if (r < 0.72) { items = [clothId(2)]; gold = 4; }
    else if (r < 0.88) { items = [clothId(1), pick(WEAPON_IDS)]; gold = 4; }
    else { items = [clothId(3)]; gold = 5; }
    if (Math.random() < 0.55) {
      items.push("loot-firewood");
      if (Math.random() < 0.45) items.push("loot-dry-grass");
    }
    if (Math.random() < 0.3) items.push("loot-feather", "loot-feather", "loot-feather");
    if (Math.random() < 0.2) items.push(...Array<string>(5).fill("ammo-arrow-1"));
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.04 * luckMult) items.push(art);
    if (Math.random() < 0.035 * luckMult) items.push("loot-grace-feather");
    return { items, gold };
  }
  // Prismatic (highest-quality chest: best source of rare relics & Grace)
  if (r < 0.38) { items = [clothId(2), clothId(2)]; gold = 6; }
  else if (r < 0.78) { items = [clothId(3)]; gold = 8; }
  else { items = [clothId(3), clothId(2)]; gold = 10; }
  if (Math.random() < 0.6) items.push("loot-firewood", "loot-firewood");
  const art = pickDiscoverableArtifact(ctx);
  if (art && Math.random() < 0.28 * luckMult) items.push(art);
  if (Math.random() < 0.22 * luckMult) items.push("loot-grace-feather");
  return { items, gold };
}

const CLOTH_SCRAP_IDS = ["loot-scraps", "loot-scraps-2", "loot-scraps-3"] as const;

/** Pick a fitting raw-material scrap ID matching the destroyed equipment's material & condition. */
export function rollDestroyedScrapId(itemId: string): string {
  const mat = ITEMS[itemId]?.material ?? "cloth";
  if (mat === "metal") return "loot-metal-scraps";
  if (mat === "rusty-metal") return "loot-rusty-scraps";
  if (mat === "leather") return "loot-leather-scraps";
  if (mat === "wood") return "loot-wood-scraps";
  return pick(CLOTH_SCRAP_IDS);
}

const BANDIT_WEAPONS_LOW = [
  "weapon-club-0",
  "weapon-shank-0",
  "weapon-bow-0",
  "weapon-hammer-0",
  "weapon-axe-0",
] as const;

const BANDIT_WEAPONS_HIGH = [
  "weapon-club-1",
  "weapon-shank-1",
  "weapon-mace-0",
  "weapon-axe-0",
  "weapon-sword-0",
  "weapon-spear-0",
] as const;

/** Roll randomized NPC Cloth equipment + weapon weighted by individual bandit strength (0 = scrappy thug, 1 = sturdy forest highwayman). */
export function rollNpcEquipment(strength = 0.35): EquippedMap {
  const s = Math.max(0, Math.min(1, strength));
  const equipped: EquippedMap = {};
  const rollStar = (): 0 | 1 | 2 | 3 => {
    const r = Math.random();
    if (r < 0.02 + s * 0.16) return 3;
    if (r < 0.12 + s * 0.34) return 2;
    if (r < 0.4 + s * 0.36) return 1;
    return 0;
  };
  // Scrawny meadow thugs wear 1–2 Cloth pieces; sturdy forest highwaymen wear up to 5–6 pieces (reasonable for early grassland/forest).
  const targetPieces = Math.min(6, Math.max(1, Math.round(1 + s * 4.5 + (Math.random() - 0.5) * 1.2)));
  const pool = [...CLOTH_SPECS].sort(() => Math.random() - 0.5).slice(0, targetPieces);
  for (const spec of pool) {
    equipped[spec.slot] = `cloth-${spec.key}-${rollStar()}`;
  }
  // Bandits also carry a weapon matched to their strength tier (rendered in-hand via ActorSheet hand sockets).
  if (Math.random() < 0.78 + s * 0.22) {
    const useHigh = s >= 0.45 && Math.random() < (s - 0.25) * 0.9;
    equipped.weapon1 = useHigh ? pick(BANDIT_WEAPONS_HIGH) : pick(BANDIT_WEAPONS_LOW);
  }
  return equipped;
}

export function getSellPrice(id: string): number {
  if (ITEMS[id]) return ITEMS[id].sellPrice;
  if (CHESTS[id]) return CHESTS[id].sellPrice;
  if (LOOT[id]) return LOOT[id].sellPrice;
  return 1;
}

export function getItemPrice(id: string): number {
  if (ITEMS[id]) return ITEMS[id].price;
  if (CHESTS[id]) return CHESTS[id].price;
  if (LOOT[id]) return LOOT[id].price;
  return 10;
}

export function rollShopStock(tab: ShopCategory, count = 6, ctx?: DiscoveryCtx): string[] {
  if (tab === "misc") {
    const pool = [
      "loot-firewood",
      "loot-firewood",
      "loot-dry-grass",
      "loot-cow-milk",
      "loot-pork-cooked-2",
      "loot-wolf-cooked-2",
      "loot-slime-gel",
      "loot-feather",
      "ammo-arrow-0",
      "chest-wooden",
      "chest-wooden",
      "chest-red",
      "chest-prismatic",
    ];
    const items = Array.from({ length: count }, () => pick(pool));
    // Very rare specialty rolls: unowned HUD artifacts & Grace Feathers show up rarely in MISC stock.
    const luckMult = Math.max(1, ctx?.luckMult ?? 1);
    const usedSlots = new Set<number>();
    const art = pickDiscoverableArtifact(ctx);
    if (art && count > 0 && Math.random() < 0.035 * luckMult) {
      const idx = Math.floor(Math.random() * count);
      items[idx] = art;
      usedSlots.add(idx);
    }
    if (count > 0 && Math.random() < 0.05 * luckMult) {
      let idx = Math.floor(Math.random() * count);
      if (usedSlots.has(idx) && count > 1) idx = (idx + 1) % count;
      items[idx] = "loot-grace-feather";
    }
    return items;
  }
  const pool = Object.values(ITEMS)
    .filter(item => item.category === tab)
    .map(item => item.id);
  return Array.from({ length: count }, () => pick(pool));
}

export type EquippedMap = Partial<Record<EquipSlot, string>>;

const SHEET_COLS = 27;
const SHEET_W = SHEET_COLS * 96;
const SHEET_H = 768;
const CELL = 96;
// Row indices matching main.ts directions:
// 0:east 1:south-east 2:south 3:south-west 4:west 5:north-west 6:north 7:north-east
const NORTH_ROWS = new Set([5, 6, 7]);

const FRONT_ORDER: readonly EquipSlot[] = [
  "wings", "back", "pants", "boots", "chest", "shoulders", "gloves", "head", "weapon1", "weapon2",
];
const BACK_ORDER: readonly EquipSlot[] = [
  "pants", "boots", "chest", "shoulders", "gloves", "head", "weapon1", "weapon2", "back", "wings",
];

export function sumEquipmentStats(equipped: EquippedMap): Required<ItemStats> {
  let hp = 0, ep = 0, power = 0, speed = 0, energy = 0, luck = 0;
  for (const id of Object.values(equipped)) {
    const item = id ? ITEMS[id] : undefined;
    if (!item) continue;
    hp += item.stats.hp ?? 0;
    ep += item.stats.ep ?? 0;
    power += item.stats.power ?? 0;
    speed += item.stats.speed ?? 0;
    energy += item.stats.energy ?? 0;
    luck += item.stats.luck ?? 0;
  }
  return { hp, ep, power, speed, energy, luck };
}

export interface CombinableGroup {
  itemId: string;
  bagIndices: number[];
  equippedSlot?: EquipSlot;
}

export function findCombinableGroups(bag: string[], equipped: EquippedMap = {}): CombinableGroup[] {
  const byId = new Map<string, { bagIndices: number[]; equippedSlot?: EquipSlot }>();
  const ensure = (id: string) => {
    let entry = byId.get(id);
    if (!entry) {
      entry = { bagIndices: [] };
      byId.set(id, entry);
    }
    return entry;
  };
  for (const [slot, id] of Object.entries(equipped) as [EquipSlot, string | undefined][]) {
    if (id && ITEMS[id]?.nextId) {
      ensure(id).equippedSlot = slot;
    }
  }
  bag.forEach((id, i) => {
    if (!ITEMS[id]?.nextId) return;
    ensure(id).bagIndices.push(i);
  });
  const groups: CombinableGroup[] = [];
  for (const [itemId, entry] of byId) {
    if (entry.equippedSlot && entry.bagIndices.length >= 2) {
      groups.push({ itemId, equippedSlot: entry.equippedSlot, bagIndices: entry.bagIndices.slice(0, 2) });
    } else if (entry.bagIndices.length >= 3) {
      groups.push({ itemId, bagIndices: entry.bagIndices.slice(0, 3) });
    }
  }
  return groups;
}

export function combineThree(
  bag: string[],
  itemId: string,
  equipped: EquippedMap = {}
): { created: string; autoEquipped: boolean; equippedSlot?: EquipSlot } | null {
  const next = ITEMS[itemId]?.nextId;
  if (!next) return null;

  let equippedSlot: EquipSlot | undefined;
  for (const [slot, id] of Object.entries(equipped) as [EquipSlot, string | undefined][]) {
    if (id === itemId) {
      equippedSlot = slot;
      break;
    }
  }

  const matches: number[] = [];
  const needFromBag = equippedSlot ? 2 : 3;
  for (let i = 0; i < bag.length && matches.length < needFromBag; i++) {
    if (bag[i] === itemId) matches.push(i);
  }
  if (matches.length < needFromBag) return null;

  if (equippedSlot) {
    // Consume the 2 matching bag copies and auto-equip the upgraded item in the same slot.
    bag.splice(matches[1], 1);
    bag.splice(matches[0], 1);
    equipped[equippedSlot] = next;
    return { created: next, autoEquipped: true, equippedSlot };
  }

  bag[matches[0]] = next;
  bag.splice(matches[2], 1);
  bag.splice(matches[1], 1);
  return { created: next, autoEquipped: false };
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!imageCache.has(url)) {
    imageCache.set(
      url,
      new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      })
    );
  }
  return imageCache.get(url)!;
}

// Hand sockets for stamping standalone 32x32 weapon sprites onto the 96x96 human sheet.
// Rows: 0:east 1:SE 2:south 3:SW 4:west 5:NW 6:north 7:NE.
type HandSocket = { x: number; y: number; angle: number; dx: number; dy: number; behind: boolean };
const HAND_SOCKETS: readonly HandSocket[] = [
  { x: 51, y: 53, angle: 34, dx: 1, dy: 0, behind: false },          // 0: east (right hand near)
  { x: 43, y: 55, angle: 66, dx: 0.7, dy: 0.6, behind: false },      // 1: south-east
  { x: 38, y: 54, angle: 122, dx: 0, dy: 0.9, behind: false },       // 2: south (viewer-left)
  { x: 39, y: 54, angle: 148, dx: -0.7, dy: 0.6, behind: false },    // 3: south-west
  { x: 44, y: 53, angle: -152, dx: -1, dy: 0, behind: true },        // 4: west (right hand far)
  { x: 42, y: 52, angle: -125, dx: -0.7, dy: -0.6, behind: true },   // 5: north-west
  { x: 58, y: 53, angle: -34, dx: 0, dy: -0.9, behind: true },       // 6: north (viewer-right)
  { x: 56, y: 52, angle: -18, dx: 0.7, dy: -0.6, behind: false },    // 7: north-east
];

const OFFHAND_SOCKETS: readonly HandSocket[] = [
  { x: 52, y: 52, angle: 22, dx: 1, dy: 0, behind: true },           // 0: east (left hand far)
  { x: 55, y: 54, angle: 36, dx: 0.7, dy: 0.6, behind: true },       // 1: south-east
  { x: 58, y: 54, angle: 58, dx: 0, dy: 0.9, behind: false },        // 2: south (viewer-right)
  { x: 52, y: 55, angle: 114, dx: -0.7, dy: 0.6, behind: false },    // 3: south-west
  { x: 45, y: 53, angle: 146, dx: -1, dy: 0, behind: false },        // 4: west (left hand near)
  { x: 40, y: 52, angle: -162, dx: -0.7, dy: -0.6, behind: false },  // 5: north-west
  { x: 38, y: 53, angle: -146, dx: 0, dy: -0.9, behind: true },      // 6: north (viewer-left)
  { x: 48, y: 52, angle: -54, dx: 0.7, dy: -0.6, behind: true },     // 7: north-east
];

function stampWeaponRow(ctx: CanvasRenderingContext2D, weaponImg: HTMLImageElement, row: number, isOffhand = false) {
  const s = isOffhand ? OFFHAND_SOCKETS[row] : HAND_SOCKETS[row];
  const sy = row * CELL;
  const phaseSign = isOffhand ? -1 : 1;
  const drawAt = (col: number, ox: number, oy: number, extraDeg: number) => {
    const cx = col * CELL + s.x + ox;
    const cy = sy + s.y + oy;
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    // Weapon 32x32 icons point upper-right (-45deg); rotate relative to that axis around grip (7,25).
    ctx.rotate(((s.angle + extraDeg + 45) * Math.PI) / 180);
    const size = 23;
    const gripX = (7 / 32) * size;
    const gripY = (25 / 32) * size;
    ctx.drawImage(weaponImg, -gripX, -gripY, size, size);
    ctx.restore();
  };

  // Col 0: Idle
  drawAt(0, 0, 0, 0);
  // Cols 1..6: Running (6 frames — off-hand swings naturally opposite main hand!)
  for (let f = 0; f < 6; f++) {
    const swing = Math.sin((f / 6) * Math.PI * 2) * phaseSign;
    drawAt(1 + f, s.dx * swing * 3, Math.abs(swing) * -1.5 + s.dy * swing * 2, swing * 18);
  }
  // Cols 7..12: Cross Punch (6 frames — off-hand follows through on alternating beat!)
  const punchThrust = isOffhand ? [1, 7, 10, 4, -2, -1] : [-3, -5, 9, 11, 5, 1];
  const punchDeg = isOffhand ? [-12, 34, 48, 18, -22, -6] : [-32, -48, 42, 54, 22, 4];
  for (let f = 0; f < 6; f++) {
    drawAt(7 + f, s.dx * punchThrust[f], s.dy * punchThrust[f] - (f === 2 || f === 3 ? 3 : 0), punchDeg[f]);
  }
  // Cols 13..19: Death (omit weapon while falling)
  // Cols 20..26: High Kick (7 frames — hold weapon steady at guard)
  for (let f = 0; f < 7; f++) {
    const lift = f >= 2 && f <= 4 ? -3 : 0;
    drawAt(20 + f, -s.dx * 2, lift, -14 * phaseSign);
  }
}

/**
 * Offscreen per-actor sprite-sheet compositor.
 * Bakes the base mannequin + all equipped item layers + dual hand-socket weapons onto one 2592x768 DynamicTexture
 * so each human stays 1 mesh, 1 draw call, and 1 real-time shadow caster.
 */
export class ActorSheet {
  readonly texture: DynamicTexture;
  private readonly baseUrl: string;
  private version = 0;
  private listeners: (() => void)[] = [];

  constructor(name: string, baseUrl: string) {
    this.baseUrl = baseUrl;
    this.texture = new DynamicTexture(
      `${name} sheet`,
      { width: SHEET_W, height: SHEET_H },
      scene,
      false,
      Texture.NEAREST_SAMPLINGMODE
    );
    this.texture.hasAlpha = true;
    this.texture.anisotropicFilteringLevel = 1;
    this.texture.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  }

  onUpdate(fn: () => void) {
    this.listeners.push(fn);
  }

  async compose(equipped: EquippedMap): Promise<void> {
    const token = ++this.version;
    const baseImg = await loadImage(this.baseUrl);
    if (!baseImg || token !== this.version) return;

    const weapon1Item = equipped.weapon1 ? ITEMS[equipped.weapon1] : undefined;
    const weapon2Item = equipped.weapon2 ? ITEMS[equipped.weapon2] : undefined;
    const [weapon1Img, weapon2Img, ...layerEntries] = await Promise.all([
      weapon1Item?.icon ? loadImage(weapon1Item.icon) : Promise.resolve(null),
      weapon2Item?.icon ? loadImage(weapon2Item.icon) : Promise.resolve(null),
      ...(Object.entries(equipped) as [EquipSlot, string | undefined][]).map(async ([slot, id]) => {
        const sheetUrl = id ? ITEMS[id]?.sheet : undefined;
        if (!sheetUrl) return [slot, null] as const;
        return [slot, await loadImage(sheetUrl)] as const;
      }),
    ]);
    if (token !== this.version) return;

    const layers = new Map<EquipSlot, HTMLImageElement>();
    for (const [slot, img] of layerEntries) {
      if (img) layers.set(slot, img);
    }

    const ctx = this.texture.getContext() as unknown as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SHEET_W, SHEET_H);

    // Draw row-by-row so back/wings/far-side weapons sit behind the body when needed.
    for (let row = 0; row < 8; row++) {
      const sy = row * CELL;
      const order = NORTH_ROWS.has(row) ? BACK_ORDER : FRONT_ORDER;
      const behindBase = NORTH_ROWS.has(row) ? [] : ["wings", "back"];

      if (weapon1Img && HAND_SOCKETS[row].behind) {
        stampWeaponRow(ctx, weapon1Img, row, false);
      }
      if (weapon2Img && OFFHAND_SOCKETS[row].behind) {
        stampWeaponRow(ctx, weapon2Img, row, true);
      }

      for (const slot of behindBase) {
        const img = layers.get(slot as EquipSlot);
        if (img) ctx.drawImage(img, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);
      }

      ctx.drawImage(baseImg, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);

      for (const slot of order) {
        if (behindBase.includes(slot)) continue;
        const img = layers.get(slot);
        if (img) ctx.drawImage(img, 0, sy, SHEET_W, CELL, 0, sy, SHEET_W, CELL);
      }

      if (weapon1Img && !HAND_SOCKETS[row].behind) {
        stampWeaponRow(ctx, weapon1Img, row, false);
      }
      if (weapon2Img && !OFFHAND_SOCKETS[row].behind) {
        stampWeaponRow(ctx, weapon2Img, row, true);
      }
    }

    this.texture.update(true);
    for (const fn of this.listeners) fn();
  }

  /** Draw the live south-facing idle cell (row 2, col 0) at exact 2x integer pixel scale (2×64 = 128px character). */
  drawSouthIdle(ctx: CanvasRenderingContext2D, width: number, height: number) {
    const src = (this.texture.getContext() as unknown as CanvasRenderingContext2D).canvas;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    // Source cell is 96×96 with the 64×64 character centered (16px padding).
    // Crop a centered window of (width/2 × height/2) art pixels and draw at exact 2× so the 64×64 char renders at 128×128 (2×64).
    const srcW = Math.min(CELL, Math.round(width / 2));
    const srcH = Math.min(CELL, Math.round(height / 2));
    const sx = Math.floor((CELL - srcW) / 2);
    const sy = 2 * CELL + Math.floor((CELL - srcH) / 2);
    ctx.drawImage(src, sx, sy, srcW, srcH, 0, 0, srcW * 2, srcH * 2);
  }
}

/** Draw a simple 32x32 pixel-art prototype icon onto a 32x32 canvas context, filling the frame. */
export function drawPrototypeIcon(ctx: CanvasRenderingContext2D, item: ItemDef) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 32, 32);
  const [light, mid, dark] = item.palette;
  const star = item.star;

  if (item.slot === "gloves") {
    const drawOne = (ox: number, oy: number) => {
      ctx.fillStyle = dark;
      if (star === 0) {
        ctx.fillRect(ox + 1, oy + 4, 13, 16);
        ctx.fillStyle = mid;
        ctx.fillRect(ox + 2, oy + 5, 11, 14);
        ctx.fillStyle = light;
        ctx.fillRect(ox + 2, oy + 7, 11, 3);
        ctx.fillRect(ox + 2, oy + 13, 11, 3);
        ctx.fillStyle = dark;
        ctx.fillRect(ox + 2, oy + 10, 11, 1);
      } else {
        const extra = star >= 2 ? 1 : 0;
        ctx.fillRect(ox + 2, oy + 1, 3, 8);
        ctx.fillRect(ox + 6, oy + 0, 3, 9);
        ctx.fillRect(ox + 10, oy + 1, 3, 8);
        ctx.fillRect(ox - 1, oy + 9, 4, 6);
        ctx.fillRect(ox + 1 - extra, oy + 8, 13 + extra * 2, 13 + star);
        ctx.fillStyle = mid;
        ctx.fillRect(ox + 3, oy + 2, 1, 7);
        ctx.fillRect(ox + 7, oy + 1, 1, 8);
        ctx.fillRect(ox + 11, oy + 2, 1, 7);
        ctx.fillRect(ox + 0, oy + 10, 2, 4);
        ctx.fillRect(ox + 2 - extra, oy + 9, 11 + extra * 2, 11 + star);
        ctx.fillStyle = light;
        ctx.fillRect(ox + 3, oy + 10, 9, 4);
        if (star >= 2) {
          ctx.fillRect(ox + 1, oy + 18, 13, 4);
          ctx.fillStyle = dark;
          ctx.fillRect(ox + 1, oy + 17, 13, 1);
        }
        if (star >= 3) {
          ctx.fillStyle = mid;
          ctx.fillRect(ox + 2, oy + 8, 11, 3);
          ctx.fillStyle = light;
          ctx.fillRect(ox + 1, oy + 19, 13, 3);
          ctx.fillStyle = dark;
          ctx.fillRect(ox + 4, oy + 14, 7, 1);
        }
      }
    };
    drawOne(2, 4);
    drawOne(15, 7);
    return;
  }

  if (item.slot === "head") {
    const tall = star === 0 ? 11 : 18 + star * 2;
    const top = star === 0 ? 10 : 5;
    ctx.fillStyle = dark;
    ctx.fillRect(7, top, 18, tall);
    ctx.fillRect(5, top + 3, 22, tall - 3);
    ctx.fillStyle = mid;
    ctx.fillRect(8, top + 1, 16, tall - 2);
    ctx.fillRect(6, top + 4, 20, tall - 5);
    ctx.fillStyle = light;
    ctx.fillRect(9, top + 2, 12, 4);
    if (star >= 1) {
      // Face opening
      ctx.fillStyle = dark;
      ctx.fillRect(10, top + 7, 12, 10);
      ctx.clearRect(11, top + 8, 10, 8);
    }
    if (star >= 3) {
      ctx.fillStyle = light;
      ctx.fillRect(8, top + 6, 16, 2);
    }
    return;
  }

  if (item.slot === "shoulders") {
    const drawPad = (x: number, w: number, h: number) => {
      ctx.fillStyle = dark;
      ctx.fillRect(x, 10, w, h);
      ctx.fillStyle = mid;
      ctx.fillRect(x + 1, 11, w - 2, h - 2);
      ctx.fillStyle = light;
      ctx.fillRect(x + 2, 12, w - 4, 3);
      if (star >= 2) {
        ctx.fillStyle = dark;
        ctx.fillRect(x + 1, 16, w - 2, 1);
      }
      if (star >= 3) {
        ctx.fillStyle = light;
        ctx.fillRect(x + 1, 10 + h - 3, w - 2, 2);
      }
    };
    const w = 10 + star;
    const h = 9 + star * 2;
    drawPad(3, w, h);
    drawPad(29 - w, w, h);
    return;
  }

  if (item.slot === "chest") {
    const sleeveH = star === 0 ? 9 : 16 + star;
    ctx.fillStyle = dark;
    ctx.fillRect(8, 5, 16, 22);
    ctx.fillRect(3, 7, 26, sleeveH);
    ctx.fillStyle = mid;
    ctx.fillRect(9, 6, 14, 20);
    ctx.fillRect(4, 8, 24, sleeveH - 2);
    ctx.fillStyle = light;
    ctx.fillRect(11, 7, 10, 4);
    if (star >= 2) {
      ctx.fillStyle = dark;
      ctx.fillRect(9, 19, 14, 2);
    }
    if (star >= 3) {
      ctx.fillStyle = light;
      ctx.fillRect(9, 24, 14, 2);
      ctx.fillRect(15, 7, 2, 17);
    }
    return;
  }

  if (item.slot === "pants") {
    const legH = star === 0 ? 11 : 19;
    ctx.fillStyle = dark;
    ctx.fillRect(6, 5, 20, 7);
    ctx.fillRect(6, 10, 9, legH);
    ctx.fillRect(17, 10, 9, legH);
    ctx.fillStyle = mid;
    ctx.fillRect(7, 6, 18, 6);
    ctx.fillRect(7, 11, 7, legH - 2);
    ctx.fillRect(18, 11, 7, legH - 2);
    ctx.fillStyle = light;
    ctx.fillRect(8, 7, 16, 2);
    if (star >= 2) {
      ctx.fillStyle = light;
      ctx.fillRect(8, 17, 5, 3);
      ctx.fillRect(19, 17, 5, 3);
    }
    return;
  }

  if (item.slot === "boots") {
    const bootH = 9 + star * 3;
    const drawBoot = (x: number) => {
      const y = 26 - bootH;
      ctx.fillStyle = dark;
      ctx.fillRect(x, y, 9, bootH);
      ctx.fillRect(x, 22, 12, 6);
      ctx.fillStyle = mid;
      ctx.fillRect(x + 1, y + 1, 7, bootH - 2);
      ctx.fillRect(x + 1, 23, 10, 4);
      ctx.fillStyle = light;
      ctx.fillRect(x + 1, y + 1, 7, 2);
    };
    drawBoot(3);
    drawBoot(17);
    return;
  }

  // Fallback diagonal weapon silhouette
  ctx.fillStyle = dark;
  for (let i = 0; i < 20; i++) ctx.fillRect(6 + i, 24 - i, 4, 4);
  ctx.fillStyle = mid;
  for (let i = 0; i < 18; i++) ctx.fillRect(7 + i, 24 - i, 2, 2);
  ctx.fillStyle = light;
  for (let i = 6; i < 18; i++) ctx.fillRect(7 + i, 23 - i, 2, 2);
}
