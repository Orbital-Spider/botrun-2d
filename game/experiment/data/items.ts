import type { Bag } from "../bag";
import { type Quality, averageCombinedQuality, getQuality, qualityStat, qualityMult, withQuality } from "../quality";
import {
  CHESTS,
  type DiscoveryCtx,
  type HudArtifactKey,
  LOOT,
  isChest,
  isLoot,
  pickDiscoverableArtifact,
  rollBaitVariant,
} from "./loot";

export * from "./loot";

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
export type ItemMaterial = "cloth" | "leather" | "metal" | "stone" | "wood";
export type EquippedMap = Partial<Record<EquipSlot, string>>;
export type EnchantLevel = 0 | 1 | 2 | 3;
export const MAX_ENCHANT_LEVEL: EnchantLevel = 3;
export type EquippedEnchantsMap = Partial<Record<EquipSlot, EnchantLevel>>;
export type EquippedQualityMap = Partial<Record<EquipSlot, Quality>>;
export const ENCHANT_SUCCESS_RATES = [0.80, 0.55, 0.32] as const;

export function getSlotEnchant(meta?: Record<string, unknown> | null): EnchantLevel {
  const raw = meta?.enchant;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0;
  const lvl = Math.floor(raw);
  return (lvl <= 0 ? 0 : lvl >= MAX_ENCHANT_LEVEL ? MAX_ENCHANT_LEVEL : lvl) as EnchantLevel;
}

export function withEnchantMeta(
  meta: Record<string, unknown> | undefined,
  lvl: EnchantLevel
): Record<string, unknown> | undefined {
  const clamped = (lvl <= 0 ? 0 : lvl >= MAX_ENCHANT_LEVEL ? MAX_ENCHANT_LEVEL : Math.floor(lvl)) as EnchantLevel;
  if (clamped <= 0) {
    if (!meta) return undefined;
    const copy = { ...meta };
    delete copy.enchant;
    return Object.keys(copy).length > 0 ? copy : undefined;
  }
  return { ...(meta ?? {}), enchant: clamped };
}

export function getEnchantSuccessChance(curLevel: EnchantLevel, luck = 1): number {
  if (curLevel >= MAX_ENCHANT_LEVEL) return 0;
  const base = (ENCHANT_SUCCESS_RATES as readonly number[])[curLevel] ?? 0;
  const luckBonus = curLevel === 2 ? Math.min(0.06, Math.max(0, (luck - 1) * 0.004)) : 0;
  return Math.min(0.95, base + luckBonus);
}

export function rollChaosEnchant(
  curLevel: EnchantLevel,
  luck = 1
): { ok: boolean; nextLevel: EnchantLevel; wasReset: boolean; chance: number } {
  const chance = getEnchantSuccessChance(curLevel, luck);
  if (curLevel >= MAX_ENCHANT_LEVEL) {
    return { ok: false, nextLevel: MAX_ENCHANT_LEVEL, wasReset: false, chance: 0 };
  }
  if (Math.random() < chance) {
    return { ok: true, nextLevel: Math.min(MAX_ENCHANT_LEVEL, curLevel + 1) as EnchantLevel, wasReset: false, chance };
  }
  return { ok: false, nextLevel: 0, wasReset: curLevel > 0, chance };
}

type CoreStatField = "power" | "speed" | "energy" | "luck";
const ARMOR_PRIMARY_FALLBACK: Record<EquipSlot, [CoreStatField, CoreStatField]> = {
  head: ["luck", "power"],
  shoulders: ["power", "energy"],
  chest: ["energy", "power"],
  gloves: ["speed", "power"],
  pants: ["speed", "luck"],
  boots: ["speed", "luck"],
  back: ["luck", "energy"],
  wings: ["speed", "luck"],
  weapon1: ["power", "speed"],
  weapon2: ["power", "speed"],
};

function getBaseEnchantedItemStats(
  itemId: string,
  enchant: EnchantLevel = 0
): Required<ItemStats> & { flatDmgBonus: number } {
  const item = ITEMS[itemId];
  if (!item) return { hp: 0, ep: 0, power: 0, speed: 0, energy: 0, luck: 0, flatDmgBonus: 0 };
  const s = item.stats;
  const baseHp = s.hp ?? 0;
  const baseEp = s.ep ?? 0;
  const basePwr = s.power ?? 0;
  const baseSpd = s.speed ?? 0;
  const baseEnr = s.energy ?? 0;
  const baseLck = s.luck ?? 0;
  if (enchant <= 0) {
    return { hp: baseHp, ep: baseEp, power: basePwr, speed: baseSpd, energy: baseEnr, luck: baseLck, flatDmgBonus: 0 };
  }

  if (isGatheringTool(itemId)) {
    if (item.isLuckyCharmFish) {
      return { hp: baseHp, ep: baseEp, power: basePwr, speed: baseSpd, energy: baseEnr, luck: baseLck, flatDmgBonus: 0 };
    }
    const rodLuck = item.isFishingRod ? baseLck + (enchant === 1 ? 1 : enchant === 2 ? 2 : 4) : 0;
    return { hp: 0, ep: 0, power: 0, speed: 0, energy: 0, luck: rodLuck, flatDmgBonus: 0 };
  }

  if (item.category === "weapon") {
    const mult = enchant === 1 ? 1.20 : enchant === 2 ? 1.45 : 1.80;
    const minPwrAdd = enchant === 1 ? 2 : enchant === 2 ? 4 : 7;
    const minSpdAdd = enchant === 1 ? 0 : enchant === 2 ? 1 : 2;
    const minLckAdd = enchant === 3 ? 1 : 0;
    const flatDmgBonus = enchant === 1 ? 3 : enchant === 2 ? 7 : 13;
    return {
      hp: baseHp > 0 ? Math.round(baseHp * mult) : 0,
      ep: baseEp > 0 ? Math.round(baseEp * mult) : 0,
      power: Math.max(Math.round(basePwr * mult), basePwr + minPwrAdd),
      speed: minSpdAdd > 0 ? Math.max(Math.round(baseSpd * mult), baseSpd + minSpdAdd) : baseSpd > 0 ? Math.round(baseSpd * mult) : 0,
      energy: baseEnr > 0 ? Math.round(baseEnr * mult) : 0,
      luck: minLckAdd > 0 ? Math.max(Math.round(baseLck * mult), baseLck + minLckAdd) : baseLck > 0 ? Math.round(baseLck * mult) : 0,
      flatDmgBonus,
    };
  }

  // Armor piece scaling (+1..+3)
  const mult = enchant === 1 ? 1.22 : enchant === 2 ? 1.50 : 1.88;
  const minHpAdd = enchant === 1 ? 18 : enchant === 2 ? 40 : 72;
  const minEpAdd = enchant === 1 ? 4 : enchant === 2 ? 9 : 16;
  const minPrimaryAdd = enchant === 1 ? 1 : enchant === 2 ? 2 : 3;
  const minSecondaryAdd = enchant === 3 ? 1 : 0;

  const coreEntries: [CoreStatField, number][] = [
    ["power", basePwr],
    ["speed", baseSpd],
    ["energy", baseEnr],
    ["luck", baseLck],
  ];
  const present = coreEntries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const [fbPrimary, fbSecondary] = ARMOR_PRIMARY_FALLBACK[item.slot] ?? ["power", "speed"];
  const primary = present[0]?.[0] ?? fbPrimary;
  const secondary = present[1]?.[0] ?? (fbSecondary !== primary ? fbSecondary : fbPrimary === "power" ? "speed" : "power");

  const out: Required<ItemStats> & { flatDmgBonus: number } = {
    hp: Math.max(Math.round(baseHp * mult), baseHp + minHpAdd),
    ep: Math.max(Math.round(baseEp * mult), baseEp + minEpAdd),
    power: basePwr > 0 ? Math.round(basePwr * mult) : 0,
    speed: baseSpd > 0 ? Math.round(baseSpd * mult) : 0,
    energy: baseEnr > 0 ? Math.round(baseEnr * mult) : 0,
    luck: baseLck > 0 ? Math.round(baseLck * mult) : 0,
    flatDmgBonus: 0,
  };
  const baseCore: Record<CoreStatField, number> = {
    power: basePwr,
    speed: baseSpd,
    energy: baseEnr,
    luck: baseLck,
  };
  out[primary] = Math.max(out[primary], baseCore[primary] + minPrimaryAdd);
  if (minSecondaryAdd > 0) {
    out[secondary] = Math.max(out[secondary], baseCore[secondary] + minSecondaryAdd);
  }
  return out;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: EquipSlot;
  category: ShopCategory;
  grade: "cloth" | "leather" | "metal";
  /** Physical material + condition used to pick matching scraps when destroyed on death */
  material: ItemMaterial;
  star: 0 | 1 | 2 | 3;
  /** Unstarred starter/utility gear (e.g. stump-found Woodcutter's Hatchet): hides all star badges & text. */
  noStar?: boolean;
  /** Marks rustic tools (like Woodcutter's Hatchet) that unlock tree woodcutting without a combat-axe star tier. */
  isWoodcuttingTool?: boolean;
  /** Marks mining tools (Miner's Pickaxe) that unlock Ore Vein pop-ups and Peck-the-Vein mining. */
  isMiningTool?: boolean;
  /** Marks 0★–3★ Fishing Rods that unlock bobber fishing spots and render via weapon-cards.ts while fishing. */
  isFishingRod?: boolean;
  /** Marks hand-held Lucky Charm fishes (single-stat charm in W1/W2, flimsy slap damage, no weapon skill). */
  isLuckyCharmFish?: boolean;
  nextId?: string;
  stats: ItemStats;
  price: number;
  sellPrice: number;
  sheet?: string;
  icon?: string;
  palette: [string, string, string];
  /** Two-handed weapons (2H polearms/melee & 2H bows) occupy both hands: W1 holds the item, W2 stays locked. */
  twoHanded?: boolean;
  /** Whether regular basic attacks cleave nearby enemies in an AoE (true on 2H melee weapons; false on unarmed, 1H & 2H bows). */
  basicAttackAoe?: boolean;
  /** Slice 10 Back equipment archetype (3D flowy Cape, pre-stocked Magical Quiver, or Traveler Pack). */
  backKind?: "cape" | "quiver" | "pack";
  /** World 3D texture for Back or Wings attachment (`./equipment/back/<id>.png`). */
  backTexture?: string;
  /** Cape vertical drape length in art pixels (`16..48`, `>=40` physically drags on the ground). */
  capeLengthPx?: number;
  /** Magical Quiver arrow reservoir capacity (`200 / 320 / 460 / 650`). */
  quiverCapacity?: number;
  /** Magical Quiver probability (`0..1`) to save an arrow on bow shot. */
  arrowSaveChance?: number;
  /** Traveler Pack bonus Bag slot capacity (`+25..+85`). */
  bagCapacityBonus?: number;
  /** Traveler Pack bonus gathered/chopped/mined resource quantity (`+1..+2`). */
  gatherBonusQty?: number;
  /** Mu-style 3D Wings archetype (`seraph` | `abyss` | `astral`). */
  wingStyle?: "seraph" | "abyss" | "astral";
  /** Direct flat movement speed bonus (`px/s`) granted by Wings for snappy flight/travel speed. */
  moveSpeedBonus?: number;
}

export interface WeaponAbility {
  name: string;
  epCost: number;
  cooldown: number;
  kind: "strike" | "slam" | "flurry" | "cleave" | "volley" | "shot";
  damageMult: number;
  range: number;
  aoeRadius?: number;
  /** Half-width of line AoE abilities (e.g. 2H Bow Piercing Shot = 28px, 2× standard width). */
  aoeWidth?: number;
  icon: string;
  description: string;
}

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

const CLOTH_PALETTES: readonly [string, string, string][] = [
  ["#d8ccb2", "#b4a383", "#7d6d55"],
  ["#c9ae84", "#9e8159", "#695237"],
  ["#a87d52", "#7d5837", "#4f3620"],
  ["#8f6139", "#c4944d", "#452a16"],
];
const CLOTH_PRICES = [6, 14, 28, 52] as const;
const CLOTH_SELL = [2, 5, 11, 22] as const;

const LEATHER_PALETTES: readonly [string, string, string][] = [
  ["#c29263", "#8e5f36", "#54351c"],
  ["#b57e4d", "#7d4e29", "#462813"],
  ["#966038", "#633b1f", "#341d0e"],
  ["#3a332e", "#b58b47", "#181412"],
];
const LEATHER_PRICES = [14, 30, 60, 112] as const;
const LEATHER_SELL = [5, 12, 24, 46] as const;

const METAL_PALETTES: readonly [string, string, string][] = [
  ["#aeb6bf", "#737b85", "#434850"],
  ["#c5ced8", "#828c98", "#484f59"],
  ["#dbe3ec", "#949faa", "#4d5561"],
  ["#edf4fc", "#cfa44e", "#3b424d"],
];
const METAL_PRICES = [26, 56, 110, 205] as const;
const METAL_SELL = [10, 22, 45, 84] as const;

interface ArmorSlotSpec {
  key: "head" | "shoulders" | "chest" | "hands" | "pants" | "boots";
  slot: EquipSlot;
  names: readonly [string, string, string, string];
  stats: readonly [ItemStats, ItemStats, ItemStats, ItemStats];
}

export const CLOTH_SPECS: readonly ArmorSlotSpec[] = [
  {
    key: "head",
    slot: "head",
    names: ["Cloth Cap", "Cloth Helmet", "Thick Cloth Helmet", "Thick Padded Cloth Helmet"],
    stats: [{ hp: 14, ep: 4 }, { hp: 30, ep: 8 }, { hp: 58, ep: 14, power: 1, luck: 1 }, { hp: 100, ep: 24, power: 2, luck: 2 }],
  },
  {
    key: "shoulders",
    slot: "shoulders",
    names: ["Cloth Covers", "Cloth Guards", "Thick Cloth Guards", "Thick Padded Cloth Guards"],
    stats: [{ hp: 14, power: 1 }, { hp: 30, ep: 4, power: 2 }, { hp: 58, ep: 8, power: 3 }, { hp: 96, ep: 14, power: 5 }],
  },
  {
    key: "chest",
    slot: "chest",
    names: ["Cloth Shirt", "Cloth Tunic", "Thick Cloth Tunic", "Thick Padded Cloth Tunic"],
    stats: [{ hp: 26, ep: 4 }, { hp: 52, ep: 10 }, { hp: 96, ep: 18, power: 1, energy: 1 }, { hp: 168, ep: 30, power: 3, energy: 2 }],
  },
  {
    key: "hands",
    slot: "gloves",
    names: ["Cloth Wraps", "Cloth Gloves", "Thick Cloth Gloves", "Thick Padded Cloth Gloves"],
    stats: [{ hp: 11, speed: 1 }, { hp: 22, ep: 4, speed: 2 }, { hp: 44, ep: 8, power: 1, speed: 3 }, { hp: 88, ep: 14, power: 2, speed: 5 }],
  },
  {
    key: "pants",
    slot: "pants",
    names: ["Cloth Shorts", "Cloth Pants", "Thick Cloth Pants", "Thick Padded Cloth Pants"],
    stats: [{ hp: 18, ep: 2 }, { hp: 40, ep: 6, speed: 1 }, { hp: 74, ep: 12, speed: 2 }, { hp: 128, ep: 20, power: 1, speed: 3, luck: 1 }],
  },
  {
    key: "boots",
    slot: "boots",
    names: ["Cloth Straps", "Cloth Shoes", "Thick Cloth Shoes", "Thick Padded Cloth Shoes"],
    stats: [{ hp: 9, speed: 2 }, { hp: 22, ep: 4, speed: 3 }, { hp: 44, ep: 8, speed: 5 }, { hp: 80, ep: 14, speed: 7 }],
  },
];

export const LEATHER_SPECS: readonly ArmorSlotSpec[] = [
  {
    key: "head",
    slot: "head",
    names: ["Simple Leather Cap", "Stitched Leather Cap", "Boiled Leather Helm", "Studded Ranger Hood"],
    stats: [
      { hp: 24, ep: 6, luck: 1 },
      { hp: 52, ep: 12, speed: 1, luck: 1 },
      { hp: 96, ep: 20, power: 1, speed: 1, luck: 2 },
      { hp: 162, ep: 32, power: 2, speed: 2, luck: 3 },
    ],
  },
  {
    key: "shoulders",
    slot: "shoulders",
    names: ["Scrap Hide Pads", "Leather Pauldrons", "Layered Hide Guards", "Studded Leather Spaulders"],
    stats: [
      { hp: 24, power: 1, speed: 1 },
      { hp: 52, ep: 6, power: 2, speed: 1 },
      { hp: 96, ep: 12, power: 4, speed: 2 },
      { hp: 158, ep: 20, power: 6, speed: 3 },
    ],
  },
  {
    key: "chest",
    slot: "chest",
    names: ["Patchwork Hide Vest", "Leather Jerkin", "Boiled Cuirass Jerkin", "Studded Brigandine Coat"],
    stats: [
      { hp: 44, ep: 6, speed: 1 },
      { hp: 88, ep: 14, power: 1, speed: 1 },
      { hp: 162, ep: 24, power: 2, speed: 2, energy: 1 },
      { hp: 272, ep: 38, power: 4, speed: 3, energy: 2 },
    ],
  },
  {
    key: "hands",
    slot: "gloves",
    names: ["Hide Wrist Straps", "Leather Gloves", "Thick Hunting Gauntlets", "Studded Leather Vambraces"],
    stats: [
      { hp: 20, speed: 1, luck: 1 },
      { hp: 40, ep: 6, power: 1, speed: 2 },
      { hp: 74, ep: 12, power: 2, speed: 4, luck: 1 },
      { hp: 140, ep: 20, power: 3, speed: 6, luck: 2 },
    ],
  },
  {
    key: "pants",
    slot: "pants",
    names: ["Rawhide Half-Chaps", "Leather Breeches", "Reinforced Riding Pants", "Studded Cuisse Breeches"],
    stats: [
      { hp: 30, ep: 4, speed: 1 },
      { hp: 66, ep: 10, speed: 2 },
      { hp: 124, ep: 18, power: 1, speed: 3, luck: 1 },
      { hp: 206, ep: 28, power: 2, speed: 4, luck: 2 },
    ],
  },
  {
    key: "boots",
    slot: "boots",
    names: ["Tied Hide Sandals", "Leather Boots", "Strapped Marcher Boots", "Studded Ranger Boots"],
    stats: [
      { hp: 18, speed: 3 },
      { hp: 40, ep: 6, speed: 4, luck: 1 },
      { hp: 74, ep: 12, speed: 6, luck: 1 },
      { hp: 128, ep: 20, speed: 9, luck: 2 },
    ],
  },
];

export const METAL_SPECS: readonly ArmorSlotSpec[] = [
  {
    key: "head",
    slot: "head",
    names: ["Dented Iron Pot-Cap", "Iron Nasal Helm", "Forged Barbute Helm", "Trimmed Knight Helm"],
    stats: [
      { hp: 40, ep: 4, energy: 1 },
      { hp: 84, ep: 10, power: 1, energy: 2 },
      { hp: 154, ep: 18, power: 2, energy: 3 },
      { hp: 256, ep: 28, power: 4, energy: 4, luck: 1 },
    ],
  },
  {
    key: "shoulders",
    slot: "shoulders",
    names: ["Strapped Iron Scraps", "Iron Shoulder Cups", "Heavy Steel Pauldrons", "Fluted Knight Pauldrons"],
    stats: [
      { hp: 40, power: 2 },
      { hp: 84, ep: 6, power: 3, energy: 1 },
      { hp: 150, ep: 12, power: 5, energy: 2 },
      { hp: 246, ep: 20, power: 8, energy: 3 },
    ],
  },
  {
    key: "chest",
    slot: "chest",
    names: ["Scrap-Plate Harness", "Iron & Mail Hauberk", "Forged Steel Breastplate", "Masterwork Knight Plate"],
    stats: [
      { hp: 70, ep: 6, energy: 1 },
      { hp: 140, ep: 14, power: 2, energy: 2 },
      { hp: 256, ep: 24, power: 4, energy: 4 },
      { hp: 422, ep: 38, power: 6, energy: 6 },
    ],
  },
  {
    key: "hands",
    slot: "gloves",
    names: ["Iron Knuckle Splints", "Iron-Backed Mittens", "Steel Splint Gauntlets", "Articulated Knight Gauntlets"],
    stats: [
      { hp: 30, power: 1 },
      { hp: 66, ep: 6, power: 2, speed: 1 },
      { hp: 118, ep: 12, power: 4, speed: 2, energy: 1 },
      { hp: 210, ep: 20, power: 6, speed: 3, energy: 2 },
    ],
  },
  {
    key: "pants",
    slot: "pants",
    names: ["Scrap-Iron Breeches", "Iron Mail Chausses", "Forged Steel Greaves", "Full Knight Leg-Plate"],
    stats: [
      { hp: 48, ep: 4, energy: 1 },
      { hp: 106, ep: 10, power: 1, energy: 2 },
      { hp: 194, ep: 18, power: 2, speed: 1, energy: 3 },
      { hp: 320, ep: 28, power: 4, speed: 2, energy: 5 },
    ],
  },
  {
    key: "boots",
    slot: "boots",
    names: ["Iron-Shod Clogs", "Iron-Capped Sabatons", "Heavy Steel Sabatons", "Knight Plate Sabatons"],
    stats: [
      { hp: 30, speed: 1, energy: 1 },
      { hp: 66, ep: 6, power: 1, speed: 2, energy: 1 },
      { hp: 118, ep: 12, power: 2, speed: 4, energy: 2 },
      { hp: 202, ep: 20, power: 3, speed: 6, energy: 3 },
    ],
  },
];

function buildArmorItems(
  grade: "cloth" | "leather" | "metal",
  specs: readonly ArmorSlotSpec[],
  prices: readonly [number, number, number, number],
  sells: readonly [number, number, number, number],
  palettes: readonly [string, string, string][]
): Record<string, ItemDef> {
  const map: Record<string, ItemDef> = {};
  for (const spec of specs) {
    for (const star of [0, 1, 2, 3] as const) {
      const id = `${grade}-${spec.key}-${star}`;
      map[id] = {
        id,
        name: spec.names[star],
        slot: spec.slot,
        category: "armor",
        grade,
        material: grade,
        star,
        nextId: star < 3 ? `${grade}-${spec.key}-${star + 1}` : undefined,
        stats: spec.stats[star],
        price: prices[star],
        sellPrice: sells[star],
        sheet: `./equipment/${id}.png`,
        icon: `./equipment/icons/${id}.png`,
        palette: palettes[star],
      };
    }
  }
  return map;
}

interface MeleeLineSpec {
  key: "club" | "shank" | "hammer" | "mace" | "axe" | "sword" | "spear";
  names: readonly [string, string, string, string];
  grades: readonly ["cloth" | "leather" | "metal", "cloth" | "leather" | "metal", "cloth" | "leather" | "metal", "cloth" | "leather" | "metal"];
  materials: readonly [ItemMaterial, ItemMaterial, ItemMaterial, ItemMaterial];
  icons: readonly [string, string, string, string];
  stats: readonly [ItemStats, ItemStats, ItemStats, ItemStats];
  prices: readonly [number, number, number, number];
  sells: readonly [number, number, number, number];
  palettes: readonly [[string, string, string], [string, string, string], [string, string, string], [string, string, string]];
  twoHanded?: boolean;
  basicAttackAoe?: boolean;
}

const MELEE_LINE_SPECS: readonly MeleeLineSpec[] = [
  {
    key: "club",
    names: ["Wooden Club", "Reinforced Club", "Ironbound Club", "Heavy Ironbound Club"],
    grades: ["cloth", "cloth", "leather", "leather"],
    materials: ["wood", "wood", "wood", "metal"],
    icons: [
      "./equipment/icons/weapon-club.png",
      "./equipment/icons/weapon-club-1.png",
      "./equipment/icons/weapon-club-2.png",
      "./equipment/icons/weapon-club-3.png",
    ],
    stats: [
      { power: 4 },
      { power: 8, hp: 14 },
      { power: 13, hp: 30 },
      { power: 19, hp: 52, energy: 1 },
    ],
    prices: [9, 20, 38, 68],
    sells: [3, 8, 15, 28],
    palettes: [
      ["#b38756", "#805a34", "#4a321b"],
      ["#c29460", "#7c5838", "#4d4640"],
      ["#b88850", "#6e5034", "#3d3835"],
      ["#d4a85c", "#7a5634", "#2f2b29"],
    ],
  },
  {
    key: "shank",
    names: ["Rusty Shank", "Iron Dagger", "Steel Dirk", "Fine Stiletto"],
    grades: ["cloth", "leather", "leather", "metal"],
    materials: ["stone", "metal", "metal", "metal"],
    icons: [
      "./equipment/icons/weapon-shank.png",
      "./equipment/icons/weapon-dagger.png",
      "./equipment/icons/weapon-shank-2.png",
      "./equipment/icons/weapon-shank-3.png",
    ],
    stats: [
      { power: 3, speed: 2 },
      { power: 7, speed: 3, luck: 1 },
      { power: 12, speed: 4, luck: 2 },
      { power: 18, speed: 6, luck: 3 },
    ],
    prices: [10, 22, 42, 74],
    sells: [4, 9, 17, 30],
    palettes: [
      ["#b8b5ab", "#7e786e", "#463c33"],
      ["#cfd4d8", "#8b9299", "#4f3a27"],
      ["#dde3e8", "#929ba3", "#44301f"],
      ["#eef4fa", "#c8a24e", "#382415"],
    ],
  },
  {
    key: "hammer",
    names: ["Stone Hammer", "Iron Hammer", "Heavy War Hammer", "Forged War Hammer"],
    grades: ["cloth", "leather", "leather", "metal"],
    materials: ["wood", "metal", "metal", "metal"],
    icons: [
      "./equipment/icons/weapon-hammer.png",
      "./equipment/icons/weapon-hammer-1.png",
      "./equipment/icons/weapon-hammer-2.png",
      "./equipment/icons/weapon-hammer-3.png",
    ],
    stats: [
      { power: 6, hp: 18 },
      { power: 10, hp: 30 },
      { power: 15, hp: 48, energy: 1 },
      { power: 22, hp: 74, energy: 2 },
    ],
    prices: [14, 26, 48, 84],
    sells: [6, 11, 20, 35],
    palettes: [
      ["#b4b2a9", "#7c7a72", "#5a422b"],
      ["#c5c9cf", "#80868e", "#523b25"],
      ["#d4dae0", "#8c949e", "#47311d"],
      ["#e6ecf2", "#c69e4b", "#3a2514"],
    ],
  },
  {
    key: "mace",
    names: ["Spiked Mace", "Flanged Mace", "Heavy Flanged Mace", "Tempered War Mace"],
    grades: ["cloth", "leather", "leather", "metal"],
    materials: ["metal", "metal", "metal", "metal"],
    icons: [
      "./equipment/icons/weapon-mace.png",
      "./equipment/icons/weapon-mace-1.png",
      "./equipment/icons/weapon-mace-2.png",
      "./equipment/icons/weapon-mace-3.png",
    ],
    stats: [
      { power: 6, ep: 4 },
      { power: 10, ep: 8 },
      { power: 15, ep: 14, energy: 1 },
      { power: 22, ep: 20, energy: 2 },
    ],
    prices: [14, 26, 48, 84],
    sells: [6, 11, 20, 35],
    palettes: [
      ["#aeb2b8", "#6f737a", "#523a24"],
      ["#c2c7ce", "#7c828a", "#4a331f"],
      ["#d5dbe2", "#8b929c", "#3f2a18"],
      ["#e8eef5", "#c8a04a", "#332010"],
    ],
  },
  {
    key: "axe",
    names: ["Iron Hatchet", "Broad Hatchet", "Battle Axe", "Tempered Battle Axe"],
    grades: ["cloth", "leather", "leather", "metal"],
    materials: ["metal", "metal", "metal", "metal"],
    icons: [
      "./equipment/icons/weapon-axe.png",
      "./equipment/icons/weapon-axe-1.png",
      "./equipment/icons/weapon-axe-2.png",
      "./equipment/icons/weapon-axe-3.png",
    ],
    stats: [
      { power: 5, speed: 1 },
      { power: 9, speed: 2 },
      { power: 14, speed: 3, hp: 18 },
      { power: 21, speed: 4, hp: 36 },
    ],
    prices: [13, 25, 46, 80],
    sells: [5, 10, 19, 33],
    palettes: [
      ["#bfc3c7", "#7e848a", "#5b3e24"],
      ["#cfd4d9", "#899098", "#50361f"],
      ["#dde2e8", "#949ca6", "#442c18"],
      ["#eef3f8", "#c69c48", "#362111"],
    ],
  },
  {
    key: "sword",
    names: ["Shortsword", "Fine Shortsword", "Steel Broadsword", "Tempered Knight Sword"],
    grades: ["cloth", "leather", "leather", "metal"],
    materials: ["metal", "metal", "metal", "metal"],
    icons: [
      "./equipment/icons/weapon-sword.png",
      "./equipment/icons/weapon-sword-1.png",
      "./equipment/icons/weapon-sword-2.png",
      "./equipment/icons/weapon-sword-3.png",
    ],
    stats: [
      { power: 5, speed: 2 },
      { power: 9, speed: 3 },
      { power: 14, speed: 4, luck: 1 },
      { power: 21, speed: 5, luck: 2 },
    ],
    prices: [14, 26, 48, 84],
    sells: [6, 11, 20, 35],
    palettes: [
      ["#d0d4d8", "#8f959c", "#6c4b27"],
      ["#dce1e6", "#989fa8", "#5d3f20"],
      ["#e6ebf0", "#a2aab4", "#4d3319"],
      ["#f3f7fc", "#cfa64e", "#3c2611"],
    ],
  },
  {
    key: "spear",
    names: ["Iron Trident", "Barbed Trident", "Steel War Trident", "Champion Trident"],
    twoHanded: true,
    basicAttackAoe: true,
    grades: ["cloth", "leather", "metal", "metal"],
    materials: ["metal", "metal", "metal", "metal"],
    icons: [
      "./equipment/icons/weapon-trident.png",
      "./equipment/icons/weapon-trident-1.png",
      "./equipment/icons/weapon-trident-2.png",
      "./equipment/icons/weapon-trident-3.png",
    ],
    stats: [
      { power: 6, ep: 6 },
      { power: 11, ep: 10 },
      { power: 16, ep: 16, speed: 1 },
      { power: 23, ep: 24, speed: 2 },
    ],
    prices: [16, 28, 52, 88],
    sells: [6, 11, 21, 36],
    palettes: [
      ["#cdd2d8", "#828a94", "#4b3826"],
      ["#d9dfe6", "#8d96a1", "#433120"],
      ["#e5ebf2", "#98a2ae", "#39291a"],
      ["#f2f7fc", "#cca24c", "#2e1f13"],
    ],
  },
];

function buildMeleeWeapons(): Record<string, ItemDef> {
  const map: Record<string, ItemDef> = {};
  for (const line of MELEE_LINE_SPECS) {
    for (const star of [0, 1, 2, 3] as const) {
      const id = `weapon-${line.key}-${star}`;
      map[id] = {
        id,
        name: line.names[star],
        slot: "weapon1",
        category: "weapon",
        grade: line.grades[star],
        material: line.materials[star],
        star,
        nextId: star < 3 ? `weapon-${line.key}-${star + 1}` : undefined,
        stats: line.stats[star],
        price: line.prices[star],
        sellPrice: line.sells[star],
        icon: line.icons[star],
        palette: line.palettes[star],
        ...(line.twoHanded ? { twoHanded: true } : {}),
        ...(line.basicAttackAoe ? { basicAttackAoe: true } : {}),
      };
    }
  }
  return map;
}

const BOW_ITEMS: Record<string, ItemDef> = {
  "weapon-bow-0": {
    id: "weapon-bow-0", name: "Short Bow", slot: "weapon1", category: "weapon", grade: "cloth", material: "wood",
    star: 0, nextId: "weapon-bow-1", stats: { power: 4, ep: 6, speed: 2, luck: 1 }, price: 12, sellPrice: 5,
    icon: "./equipment/icons/weapon-bow.png", palette: ["#b88d59", "#855d34", "#4a331d"], twoHanded: true,
  },
  "weapon-bow-1": {
    id: "weapon-bow-1", name: "Recurve Bow", slot: "weapon1", category: "weapon", grade: "cloth", material: "wood",
    star: 1, nextId: "weapon-bow-2", stats: { power: 8, ep: 8, speed: 3, luck: 1 }, price: 24, sellPrice: 10,
    icon: "./equipment/icons/weapon-bow-1.png", palette: ["#a8743f", "#6e4826", "#3b2614"], twoHanded: true,
  },
  "weapon-bow-2": {
    id: "weapon-bow-2", name: "Hunting Bow", slot: "weapon1", category: "weapon", grade: "leather", material: "wood",
    star: 2, nextId: "weapon-bow-3", stats: { power: 13, ep: 12, speed: 4, luck: 2 }, price: 44, sellPrice: 18,
    icon: "./equipment/icons/weapon-bow-2.png", palette: ["#8a5a30", "#5a3a1c", "#2f1d0e"], twoHanded: true,
  },
  "weapon-bow-3": {
    id: "weapon-bow-3", name: "Reinforced Longbow", slot: "weapon1", category: "weapon", grade: "leather", material: "wood",
    star: 3, stats: { power: 19, ep: 16, speed: 5, luck: 3 }, price: 78, sellPrice: 32,
    icon: "./equipment/icons/weapon-bow-3.png", palette: ["#6f4424", "#c49a4c", "#2a180b"], twoHanded: true,
  },
};

const STARTER_TOOL_ITEMS: Record<string, ItemDef> = {
  "weapon-hatchet": {
    id: "weapon-hatchet",
    name: "Woodcutter's Hatchet",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 0,
    noStar: true,
    isWoodcuttingTool: true,
    stats: {},
    price: 12,
    sellPrice: 4,
    icon: "./equipment/icons/weapon-hatchet.png",
    palette: ["#a8aeb3", "#6f757b", "#593e25"],
  },
  "weapon-pickaxe": {
    id: "weapon-pickaxe",
    name: "Miner's Pickaxe",
    slot: "weapon1",
    category: "weapon",
    grade: "metal",
    material: "metal",
    star: 0,
    noStar: true,
    isMiningTool: true,
    stats: {},
    price: 14,
    sellPrice: 5,
    icon: "./equipment/icons/weapon-pickaxe.png",
    palette: ["#c2cad4", "#8a623e", "#3d2b1a"],
  },
  "weapon-rod-0": {
    id: "weapon-rod-0",
    name: "Improvised Willow Rod",
    slot: "weapon1",
    category: "weapon",
    grade: "cloth",
    material: "wood",
    star: 0,
    isFishingRod: true,
    nextId: "weapon-rod-1",
    stats: { luck: 1 },
    price: 16,
    sellPrice: 6,
    icon: "./equipment/icons/weapon-rod-0.png",
    palette: ["#b39469", "#8a6d49", "#5e4933"],
  },
  "weapon-rod-1": {
    id: "weapon-rod-1",
    name: "Ashwood Angler Rod",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "wood",
    star: 1,
    isFishingRod: true,
    nextId: "weapon-rod-2",
    stats: { luck: 2 },
    price: 38,
    sellPrice: 15,
    icon: "./equipment/icons/weapon-rod-1.png",
    palette: ["#c8a779", "#9e7d53", "#6a5238"],
  },
  "weapon-rod-2": {
    id: "weapon-rod-2",
    name: "Brass-Reel River Rod",
    slot: "weapon1",
    category: "weapon",
    grade: "leather",
    material: "wood",
    star: 2,
    isFishingRod: true,
    nextId: "weapon-rod-3",
    stats: { luck: 4 },
    price: 78,
    sellPrice: 31,
    icon: "./equipment/icons/weapon-rod-2.png",
    palette: ["#e6c678", "#a37e57", "#573d29"],
  },
  "weapon-rod-3": {
    id: "weapon-rod-3",
    name: "Masterwork Bronze Rod",
    slot: "weapon1",
    category: "weapon",
    grade: "metal",
    material: "wood",
    star: 3,
    isFishingRod: true,
    stats: { luck: 7 },
    price: 145,
    sellPrice: 58,
    icon: "./equipment/icons/weapon-rod-3.png",
    palette: ["#edd088", "#c99749", "#463122"],
  },
};

function buildLuckyCharmFishes(): Record<string, ItemDef> {
  const map: Record<string, ItemDef> = {};
  const specs = [
    {
      prefix: "weapon-charm-koi",
      iconBase: "loot-fish-koi",
      name: "Sunscale Koi Charm",
      statKey: "luck" as const,
      statVals: [2, 4, 7, 11] as const,
      sell: [11, 16, 26, 44] as const,
      palette: ["#f2a66d", "#d46a38", "#6e2e16"] as [string, string, string],
    },
    {
      prefix: "weapon-charm-blindfish",
      iconBase: "loot-fish-blindfish",
      name: "Crypt Angler Charm",
      statKey: "energy" as const,
      statVals: [2, 4, 7, 11] as const,
      sell: [14, 21, 33, 54] as const,
      palette: ["#c9d89c", "#6b8562", "#2b382c"] as [string, string, string],
    },
  ];
  for (const sp of specs) {
    for (const star of [0, 1, 2, 3] as const) {
      const id = `${sp.prefix}-${star}`;
      const iconSuffix = star === 0 ? "-sm" : star === 1 ? "" : "-lg";
      const sellPrice = sp.sell[star];
      map[id] = {
        id,
        name: sp.name,
        slot: "weapon1",
        category: "weapon",
        grade: "cloth",
        material: "leather",
        star,
        isLuckyCharmFish: true,
        nextId: star < 3 ? `${sp.prefix}-${star + 1}` : undefined,
        stats: { [sp.statKey]: sp.statVals[star] },
        price: sellPrice * 2 + 4,
        sellPrice,
        icon: `./equipment/icons/${sp.iconBase}${iconSuffix}.png`,
        palette: sp.palette,
      };
    }
  }
  return map;
}

const WEAPON_ITEMS: Record<string, ItemDef> = {
  ...buildMeleeWeapons(),
  ...BOW_ITEMS,
  ...STARTER_TOOL_ITEMS,
  ...buildLuckyCharmFishes(),
};

// Slice 10: 3D Back Gear (11 Capes across 3 chains, 4 Magical Quivers, 4 Traveler Packs) & 12 Mu-Style 3D Wings
const BACK_AND_WING_ITEMS: Record<string, ItemDef> = {
  // Cape Chain 1: Wayfarer -> Crimson Warlord
  "back-cape-0": {
    id: "back-cape-0", name: "Rough Burlap Half-Mantel", slot: "back", category: "armor",
    grade: "cloth", material: "cloth", star: 0, nextId: "back-cape-1",
    backKind: "cape", capeLengthPx: 25, backTexture: "./equipment/back/back-cape-0.png",
    icon: "./equipment/icons/back-cape-0.png",
    stats: { hp: 18, ep: 4, luck: 1 }, price: 14, sellPrice: 5,
    palette: ["#c9b490", "#967e5b", "#5c4a32"],
  },
  "back-cape-1": {
    id: "back-cape-1", name: "Russet Ranger Cloak", slot: "back", category: "armor",
    grade: "cloth", material: "cloth", star: 1, nextId: "back-cape-2",
    backKind: "cape", capeLengthPx: 36, backTexture: "./equipment/back/back-cape-1.png",
    icon: "./equipment/icons/back-cape-1.png",
    stats: { hp: 40, ep: 10, power: 1, luck: 1 }, price: 32, sellPrice: 12,
    palette: ["#b36b44", "#7e462a", "#472515"],
  },
  "back-cape-2": {
    id: "back-cape-2", name: "Crimson-Burgundy Knight Cape", slot: "back", category: "armor",
    grade: "leather", material: "cloth", star: 2, nextId: "back-cape-3",
    backKind: "cape", capeLengthPx: 46, backTexture: "./equipment/back/back-cape-2.png",
    icon: "./equipment/icons/back-cape-2.png",
    stats: { hp: 80, ep: 18, power: 2, energy: 1, luck: 2 }, price: 68, sellPrice: 28,
    palette: ["#9e3333", "#691e20", "#3a1012"],
  },
  "back-cape-3": {
    id: "back-cape-3", name: "Imperial Crimson Greatcloak", slot: "back", category: "armor",
    grade: "metal", material: "cloth", star: 3,
    backKind: "cape", capeLengthPx: 60, backTexture: "./equipment/back/back-cape-3.png",
    icon: "./equipment/icons/back-cape-3.png",
    stats: { hp: 140, ep: 30, power: 4, energy: 2, luck: 3 }, price: 138, sellPrice: 56,
    palette: ["#b83232", "#c99b44", "#401012"],
  },

  // Cape Chain 2: Scout -> Ranger-Lord
  "back-cloak-0": {
    id: "back-cloak-0", name: "Patched Linen Half-Cape", slot: "back", category: "armor",
    grade: "cloth", material: "cloth", star: 0, nextId: "back-cloak-1",
    backKind: "cape", capeLengthPx: 25, backTexture: "./equipment/back/back-cloak-0.png",
    icon: "./equipment/icons/back-cloak-0.png",
    stats: { hp: 16, ep: 5, speed: 1 }, price: 14, sellPrice: 5,
    palette: ["#d0c2a4", "#9c8d6f", "#5e5340"],
  },
  "back-cloak-1": {
    id: "back-cloak-1", name: "Forest-Olive Travel Cloak", slot: "back", category: "armor",
    grade: "cloth", material: "cloth", star: 1, nextId: "back-cloak-2",
    backKind: "cape", capeLengthPx: 36, backTexture: "./equipment/back/back-cloak-1.png",
    icon: "./equipment/icons/back-cloak-1.png",
    stats: { hp: 36, ep: 12, speed: 1, luck: 1 }, price: 32, sellPrice: 12,
    palette: ["#6d7d52", "#4b5937", "#2b331f"],
  },
  "back-cloak-2": {
    id: "back-cloak-2", name: "Charcoal & Bronze Banded Cape", slot: "back", category: "armor",
    grade: "leather", material: "cloth", star: 2, nextId: "back-cloak-3",
    backKind: "cape", capeLengthPx: 46, backTexture: "./equipment/back/back-cloak-2.png",
    icon: "./equipment/icons/back-cloak-2.png",
    stats: { hp: 74, ep: 20, speed: 2, energy: 1, luck: 2 }, price: 68, sellPrice: 28,
    palette: ["#5a5c60", "#b88a46", "#26282b"],
  },
  "back-cloak-3": {
    id: "back-cloak-3", name: "Emerald Ranger-Lord Greatcloak", slot: "back", category: "armor",
    grade: "metal", material: "cloth", star: 3,
    backKind: "cape", capeLengthPx: 60, backTexture: "./equipment/back/back-cloak-3.png",
    icon: "./equipment/icons/back-cloak-3.png",
    stats: { hp: 132, ep: 34, speed: 4, energy: 2, luck: 3 }, price: 138, sellPrice: 56,
    palette: ["#385e4c", "#c29c4c", "#182b23"],
  },

  // Cape Chain 3: Road -> Obsidian Sovereign (1*..3* drop & Trader line)
  "back-mantle-1": {
    id: "back-mantle-1", name: "Charcoal-Slate Road Cloak", slot: "back", category: "armor",
    grade: "cloth", material: "cloth", star: 1, nextId: "back-mantle-2",
    backKind: "cape", capeLengthPx: 36, backTexture: "./equipment/back/back-mantle-1.png",
    icon: "./equipment/icons/back-mantle-1.png",
    stats: { hp: 40, ep: 12, energy: 1, luck: 1 }, price: 34, sellPrice: 13,
    palette: ["#646a72", "#424850", "#22262b"],
  },
  "back-mantle-2": {
    id: "back-mantle-2", name: "Midnight-Navy War-Cape", slot: "back", category: "armor",
    grade: "leather", material: "cloth", star: 2, nextId: "back-mantle-3",
    backKind: "cape", capeLengthPx: 46, backTexture: "./equipment/back/back-mantle-2.png",
    icon: "./equipment/icons/back-mantle-2.png",
    stats: { hp: 84, ep: 22, power: 1, energy: 2, luck: 2 }, price: 72, sellPrice: 30,
    palette: ["#394b6b", "#22304a", "#111826"],
  },
  "back-mantle-3": {
    id: "back-mantle-3", name: "Obsidian Sovereign Greatcloak", slot: "back", category: "armor",
    grade: "metal", material: "cloth", star: 3,
    backKind: "cape", capeLengthPx: 60, backTexture: "./equipment/back/back-mantle-3.png",
    icon: "./equipment/icons/back-mantle-3.png",
    stats: { hp: 146, ep: 36, power: 3, energy: 3, luck: 3 }, price: 146, sellPrice: 60,
    palette: ["#323038", "#d6ad4e", "#141318"],
  },

  // Magical Quivers (0*..3*: pre-stocked 200..650 arrows + 15%..35% Arrow Saver)
  "back-quiver-0": {
    id: "back-quiver-0", name: "Rawhide Bundle Quiver", slot: "back", category: "armor",
    grade: "leather", material: "leather", star: 0, nextId: "back-quiver-1",
    backKind: "quiver", quiverCapacity: 200, arrowSaveChance: 0.15,
    backTexture: "./equipment/back/back-quiver-0.png", icon: "./equipment/icons/back-quiver-0.png",
    stats: { hp: 18, speed: 1, luck: 1 }, price: 24, sellPrice: 9,
    palette: ["#b07c4b", "#7a512d", "#452c16"],
  },
  "back-quiver-1": {
    id: "back-quiver-1", name: "Ranger Buckled Quiver", slot: "back", category: "armor",
    grade: "leather", material: "leather", star: 1, nextId: "back-quiver-2",
    backKind: "quiver", quiverCapacity: 320, arrowSaveChance: 0.22,
    backTexture: "./equipment/back/back-quiver-1.png", icon: "./equipment/icons/back-quiver-1.png",
    stats: { hp: 40, ep: 6, speed: 2, luck: 1 }, price: 48, sellPrice: 19,
    palette: ["#9c683b", "#6e4422", "#3b2210"],
  },
  "back-quiver-2": {
    id: "back-quiver-2", name: "Iron-Banded Huntsman Quiver", slot: "back", category: "armor",
    grade: "leather", material: "leather", star: 2, nextId: "back-quiver-3",
    backKind: "quiver", quiverCapacity: 460, arrowSaveChance: 0.28,
    backTexture: "./equipment/back/back-quiver-2.png", icon: "./equipment/icons/back-quiver-2.png",
    stats: { hp: 70, ep: 12, power: 1, speed: 3, luck: 2 }, price: 88, sellPrice: 36,
    palette: ["#754e30", "#6c747e", "#2b1b10"],
  },
  "back-quiver-3": {
    id: "back-quiver-3", name: "Masterwork Aether Quiver", slot: "back", category: "armor",
    grade: "metal", material: "leather", star: 3,
    backKind: "quiver", quiverCapacity: 650, arrowSaveChance: 0.35,
    backTexture: "./equipment/back/back-quiver-3.png", icon: "./equipment/icons/back-quiver-3.png",
    stats: { hp: 118, ep: 22, power: 2, speed: 5, luck: 3 }, price: 158, sellPrice: 64,
    palette: ["#5a3b26", "#d4a648", "#24170f"],
  },

  // Traveler Packs (0*..3*: +Bag Capacity & +1..+2 Gather/Chop/Mine yield)
  "back-pack-0": {
    id: "back-pack-0", name: "Knotted Canvas Bindle-Sack", slot: "back", category: "armor",
    grade: "cloth", material: "cloth", star: 0, nextId: "back-pack-1",
    backKind: "pack", bagCapacityBonus: 25, gatherBonusQty: 1,
    backTexture: "./equipment/back/back-pack-0.png", icon: "./equipment/icons/back-pack-0.png",
    stats: { hp: 22, ep: 4, energy: 1 }, price: 24, sellPrice: 9,
    palette: ["#ccb896", "#948060", "#594b36"],
  },
  "back-pack-1": {
    id: "back-pack-1", name: "Drawstring Cowhide Pack", slot: "back", category: "armor",
    grade: "leather", material: "leather", star: 1, nextId: "back-pack-2",
    backKind: "pack", bagCapacityBonus: 40, gatherBonusQty: 1,
    backTexture: "./equipment/back/back-pack-1.png", icon: "./equipment/icons/back-pack-1.png",
    stats: { hp: 48, ep: 10, energy: 2, luck: 1 }, price: 52, sellPrice: 21,
    palette: ["#ab7546", "#784d2a", "#422814"],
  },
  "back-pack-2": {
    id: "back-pack-2", name: "Timber-Frame Prospector Pack", slot: "back", category: "armor",
    grade: "leather", material: "leather", star: 2, nextId: "back-pack-3",
    backKind: "pack", bagCapacityBonus: 60, gatherBonusQty: 1,
    backTexture: "./equipment/back/back-pack-2.png", icon: "./equipment/icons/back-pack-2.png",
    stats: { hp: 88, ep: 18, energy: 3, luck: 2 }, price: 96, sellPrice: 39,
    palette: ["#8f6239", "#614023", "#332010"],
  },
  "back-pack-3": {
    id: "back-pack-3", name: "Oiled-Hide Quartermaster Pack", slot: "back", category: "armor",
    grade: "metal", material: "leather", star: 3,
    backKind: "pack", bagCapacityBonus: 85, gatherBonusQty: 2,
    backTexture: "./equipment/back/back-pack-3.png", icon: "./equipment/icons/back-pack-3.png",
    stats: { hp: 146, ep: 28, power: 1, energy: 4, luck: 3 }, price: 168, sellPrice: 68,
    palette: ["#6b4528", "#9e8e78", "#2b1a0e"],
  },

  // 3D Wings — Seraph Chain (0*..3*: High SPD + Move Speed + EP/ENR; 2*–3* Float & Warm Gold Wing Glow)
  "wings-seraph-0": {
    id: "wings-seraph-0", name: "Raven Fledgling Wings", slot: "wings", category: "armor",
    grade: "cloth", material: "cloth", star: 0, nextId: "wings-seraph-1",
    wingStyle: "seraph", moveSpeedBonus: 8, backTexture: "./equipment/back/wings-seraph-0.png",
    icon: "./equipment/icons/wings-seraph-0.png",
    stats: { hp: 22, ep: 8, energy: 1, speed: 4 }, price: 48, sellPrice: 18,
    palette: ["#4a4d54", "#2a2c32", "#141518"],
  },
  "wings-seraph-1": {
    id: "wings-seraph-1", name: "Ivory Swan-Angel Wings", slot: "wings", category: "armor",
    grade: "leather", material: "cloth", star: 1, nextId: "wings-seraph-2",
    wingStyle: "seraph", moveSpeedBonus: 15, backTexture: "./equipment/back/wings-seraph-1.png",
    icon: "./equipment/icons/wings-seraph-1.png",
    stats: { hp: 52, ep: 18, energy: 2, speed: 8, luck: 1 }, price: 98, sellPrice: 38,
    palette: ["#f2ece0", "#cfc5b4", "#877c6b"],
  },
  "wings-seraph-2": {
    id: "wings-seraph-2", name: "Valkyrie Bronze Pinions", slot: "wings", category: "armor",
    grade: "metal", material: "metal", star: 2, nextId: "wings-seraph-3",
    wingStyle: "seraph", moveSpeedBonus: 24, backTexture: "./equipment/back/wings-seraph-2.png",
    icon: "./equipment/icons/wings-seraph-2.png",
    stats: { hp: 102, ep: 32, power: 2, energy: 3, speed: 13 }, price: 185, sellPrice: 74,
    palette: ["#f0e4c8", "#c89b44", "#6e5120"],
  },
  "wings-seraph-3": {
    id: "wings-seraph-3", name: "Radiant Seraphim Greatwings", slot: "wings", category: "armor",
    grade: "metal", material: "metal", star: 3,
    wingStyle: "seraph", moveSpeedBonus: 34, backTexture: "./equipment/back/wings-seraph-3.png",
    icon: "./equipment/icons/wings-seraph-3.png",
    stats: { hp: 172, ep: 52, power: 3, energy: 5, speed: 20, luck: 2 }, price: 320, sellPrice: 128,
    palette: ["#fff6dc", "#e6b84c", "#8c641c"],
  },

  // 3D Wings — Abyss Chain (0*..3*: High SPD + Move Speed + PWR/LCK; 2*–3* Float & Arcane Glow)
  "wings-abyss-0": {
    id: "wings-abyss-0", name: "Amber Fae Gossamer Wings", slot: "wings", category: "armor",
    grade: "cloth", material: "cloth", star: 0, nextId: "wings-abyss-1",
    wingStyle: "abyss", moveSpeedBonus: 8, backTexture: "./equipment/back/wings-abyss-0.png",
    icon: "./equipment/icons/wings-abyss-0.png",
    stats: { hp: 22, ep: 6, power: 1, speed: 4, luck: 1 }, price: 48, sellPrice: 18,
    palette: ["#ebb95e", "#b87c2a", "#633f12"],
  },
  "wings-abyss-1": {
    id: "wings-abyss-1", name: "Gargoyle Bat-Membrane Wings", slot: "wings", category: "armor",
    grade: "leather", material: "leather", star: 1, nextId: "wings-abyss-2",
    wingStyle: "abyss", moveSpeedBonus: 15, backTexture: "./equipment/back/wings-abyss-1.png",
    icon: "./equipment/icons/wings-abyss-1.png",
    stats: { hp: 58, ep: 12, power: 2, speed: 8, luck: 1 }, price: 98, sellPrice: 38,
    palette: ["#8c3a32", "#54221e", "#261010"],
  },
  "wings-abyss-2": {
    id: "wings-abyss-2", name: "Crypt Bone & Shadow Wings", slot: "wings", category: "armor",
    grade: "metal", material: "leather", star: 2, nextId: "wings-abyss-3",
    wingStyle: "abyss", moveSpeedBonus: 24, backTexture: "./equipment/back/wings-abyss-2.png",
    icon: "./equipment/icons/wings-abyss-2.png",
    stats: { hp: 110, ep: 22, power: 4, speed: 13, luck: 2 }, price: 185, sellPrice: 74,
    palette: ["#d8cfb8", "#584463", "#231a29"],
  },
  "wings-abyss-3": {
    id: "wings-abyss-3", name: "Obsidian Abyssal Dragon Wings", slot: "wings", category: "armor",
    grade: "metal", material: "metal", star: 3,
    wingStyle: "abyss", moveSpeedBonus: 34, backTexture: "./equipment/back/wings-abyss-3.png",
    icon: "./equipment/icons/wings-abyss-3.png",
    stats: { hp: 184, ep: 36, power: 6, speed: 20, luck: 3 }, price: 320, sellPrice: 128,
    palette: ["#4a364c", "#c83848", "#17111a"],
  },

  // 3D Wings — Astral Chain (0*..3*: Highest SPD + Move Speed + LCK/EP; 2*–3* Float & Arcane Glow)
  "wings-astral-0": {
    id: "wings-astral-0", name: "Tawny Hawk Fledgling Wings", slot: "wings", category: "armor",
    grade: "cloth", material: "cloth", star: 0, nextId: "wings-astral-1",
    wingStyle: "astral", moveSpeedBonus: 9, backTexture: "./equipment/back/wings-astral-0.png",
    icon: "./equipment/icons/wings-astral-0.png",
    stats: { hp: 18, ep: 6, speed: 5, luck: 1 }, price: 48, sellPrice: 18,
    palette: ["#c29868", "#8a633b", "#4a321b"],
  },
  "wings-astral-1": {
    id: "wings-astral-1", name: "Storm-Silver Falcon Wings", slot: "wings", category: "armor",
    grade: "leather", material: "cloth", star: 1, nextId: "wings-astral-2",
    wingStyle: "astral", moveSpeedBonus: 16, backTexture: "./equipment/back/wings-astral-1.png",
    icon: "./equipment/icons/wings-astral-1.png",
    stats: { hp: 44, ep: 14, speed: 9, luck: 2 }, price: 98, sellPrice: 38,
    palette: ["#b8c2cc", "#768290", "#3b434d"],
  },
  "wings-astral-2": {
    id: "wings-astral-2", name: "Ember-Tipped Phoenix Wings", slot: "wings", category: "armor",
    grade: "metal", material: "cloth", star: 2, nextId: "wings-astral-3",
    wingStyle: "astral", moveSpeedBonus: 26, backTexture: "./equipment/back/wings-astral-2.png",
    icon: "./equipment/icons/wings-astral-2.png",
    stats: { hp: 92, ep: 26, power: 2, speed: 15, luck: 3 }, price: 185, sellPrice: 74,
    palette: ["#e88538", "#b83622", "#541610"],
  },
  "wings-astral-3": {
    id: "wings-astral-3", name: "Astral Sovereign Greatwings", slot: "wings", category: "armor",
    grade: "metal", material: "metal", star: 3,
    wingStyle: "astral", moveSpeedBonus: 36, backTexture: "./equipment/back/wings-astral-3.png",
    icon: "./equipment/icons/wings-astral-3.png",
    stats: { hp: 158, ep: 44, power: 2, speed: 22, energy: 2, luck: 4 }, price: 320, sellPrice: 128,
    palette: ["#5a68a6", "#e6ba54", "#1d2342"],
  },
};

export const ITEMS: Record<string, ItemDef> = {
  ...buildArmorItems("cloth", CLOTH_SPECS, CLOTH_PRICES, CLOTH_SELL, CLOTH_PALETTES),
  ...buildArmorItems("leather", LEATHER_SPECS, LEATHER_PRICES, LEATHER_SELL, LEATHER_PALETTES),
  ...buildArmorItems("metal", METAL_SPECS, METAL_PRICES, METAL_SELL, METAL_PALETTES),
  ...BACK_AND_WING_ITEMS,
  ...WEAPON_ITEMS,
};

/**
 * Returns woodcutting tier for any axe/hatchet item:
 * - `0..3` for starred battle axes (`weapon-axe-0..3`, granting bonus wood/scraps)
 * - `-1` for the no-star stump-found `weapon-hatchet` (enables tree chopping with baseline yield)
 * - `null` for non-axe items
 */
export function getAxeWoodcuttingTier(itemId?: string): number | null {
  if (!itemId) return null;
  const item = ITEMS[itemId];
  if (!item) return null;
  if (itemId.startsWith("weapon-axe-")) return item.star;
  if (item.isWoodcuttingTool) return -1;
  return null;
}

/** True when `itemId` is a Miner's Pickaxe unlocking Ore Vein pop-ups and Peck-the-Vein mining. */
export function isPickaxeTool(itemId?: string): boolean {
  if (!itemId) return false;
  return itemId === "weapon-pickaxe" || Boolean(ITEMS[itemId]?.isMiningTool);
}

/** True when `itemId` is any 0★–3★ Fishing Rod unlocking Pond/River fishing spots. */
export function isFishingRodTool(itemId?: string): boolean {
  if (!itemId) return false;
  return itemId.startsWith("weapon-rod-") || Boolean(ITEMS[itemId]?.isFishingRod);
}

/** Returns Fishing Rod star tier (`0..3`) or `null` for non-rods. */
export function getFishingRodTier(itemId?: string): 0 | 1 | 2 | 3 | null {
  if (!itemId || !isFishingRodTool(itemId)) return null;
  const item = ITEMS[itemId];
  return item ? item.star : null;
}

/** Best owned Fishing Rod across equipped `W1`/`W2` and `Bag.slots` (prioritizing star, then `+1..+3` enchant). */
export function getBestOwnedFishingRod(
  equipped: EquippedMap,
  equippedEnchants: EquippedEnchantsMap | undefined,
  bag: Bag,
  qualities?: EquippedQualityMap
): { id: string; star: 0 | 1 | 2 | 3; enchant: EnchantLevel; quality: Quality } | null {
  let best: { id: string; star: 0 | 1 | 2 | 3; enchant: EnchantLevel; quality: Quality } | null = null;
  const consider = (id: string | undefined, ench: EnchantLevel, quality: Quality) => {
    if (!id || !isFishingRodTool(id)) return;
    const item = ITEMS[id];
    if (!item) return;
    if (!best || item.star > best.star || (item.star === best.star && (ench > best.enchant || (ench === best.enchant && quality > best.quality)))) {
      best = { id, star: item.star, enchant: ench, quality };
    }
  };
  consider(equipped.weapon1, equippedEnchants?.weapon1 ?? 0, qualities?.weapon1 ?? 1);
  consider(equipped.weapon2, equippedEnchants?.weapon2 ?? 0, qualities?.weapon2 ?? 1);
  for (let i = 0; i < bag.slots.length; i++) {
    const s = bag.slots[i];
    if (s.qty <= 0) continue;
    if (isFishingRodTool(s.id)) {
      consider(s.id, getSlotEnchant(s.meta), getQuality(s.meta));
    }
  }
  return best;
}

/**
 * Returns combat Hammer star tier (`0..3`) for bonus ore yield while mining with a Pickaxe
 * (`0★–1★` = +1 bonus ore, `2★–3★` = +2 bonus ore), or `null` for non-hammers.
 */
export function getHammerMiningBonusTier(itemId?: string): 0 | 1 | 2 | 3 | null {
  if (!itemId || !itemId.startsWith("weapon-hammer-")) return null;
  const item = ITEMS[itemId];
  return item ? item.star : null;
}

/** True for crafting/gathering utility tools (`weapon-hatchet`, `weapon-pickaxe`, `weapon-rod-0..3`) and hand-held Lucky Charm fishes. */
export function isGatheringTool(itemId?: string): boolean {
  const item = itemId ? ITEMS[itemId] : undefined;
  return Boolean(item && (item.isFishingRod || item.isWoodcuttingTool || item.isMiningTool || item.isLuckyCharmFish));
}

/** True for real combat weapons (excludes gathering tools such as hatchets, pickaxes, and fishing rods). */
export function isCombatWeapon(itemId?: string): boolean {
  return Boolean(itemId && ITEMS[itemId]?.category === "weapon" && !isGatheringTool(itemId));
}

export function isTwoHanded(weaponId?: string): boolean {
  return Boolean(weaponId && ITEMS[weaponId]?.twoHanded);
}

export function isBow(weaponId?: string): boolean {
  return Boolean(weaponId && ITEMS[weaponId]?.twoHanded && weaponId.startsWith("weapon-bow"));
}

/** True only for two-handed melee weapons (e.g. Trident/Pitchfork); unarmed, 1H weapons, and 2H bows have single-target basic attacks. */
export function hasBasicAttackAoe(weaponId?: string): boolean {
  const item = weaponId ? ITEMS[weaponId] : undefined;
  return Boolean(item?.twoHanded && item.basicAttackAoe && !isBow(weaponId));
}

export function getBowTiming(weaponId?: string): { aim: number; draw: number; recover: number; range: number } {
  const star = (weaponId && ITEMS[weaponId]?.star) || 0;
  return {
    aim: 0.25 * (1 - 0.15 * star),
    draw: 0.45 * (1 - 0.1 * star),
    recover: 0.2,
    range: 122,
  };
}

export function getWeaponAbility(weaponId?: string): WeaponAbility | null {
  if (!weaponId || !ITEMS[weaponId] || isGatheringTool(weaponId)) return null;
  const twoH = Boolean(ITEMS[weaponId].twoHanded);
  if (
    weaponId.startsWith("weapon-club") ||
    weaponId.startsWith("weapon-hammer") ||
    weaponId.startsWith("weapon-mace")
  ) {
    return {
      name: "Crushing Blow",
      epCost: 60,
      cooldown: 6,
      kind: "slam",
      damageMult: 2.1,
      range: twoH ? 64 : 36,
      aoeRadius: twoH ? 96 : 48,
      icon: "./hud/ab-slam.png",
      description: twoH ? "Broad 2H AoE slam (2× radius)" : "AoE slam hitting nearby enemies",
    };
  }
  if (weaponId.startsWith("weapon-shank")) {
    return { name: "Flurry Stab", epCost: 42, cooldown: 4, kind: "flurry", damageMult: 2.4, range: 30, icon: "./hud/ab-flurry.png", description: "Rapid burst + 3s haste" };
  }
  if (weaponId.startsWith("weapon-bow")) {
    return {
      name: "Piercing Shot",
      epCost: 48,
      cooldown: 4.5,
      kind: "volley",
      damageMult: 2.2,
      range: 155,
      aoeWidth: 28,
      icon: "./hud/ab-volley.png",
      description: "Broad 2H piercing shot (2× width) hits every foe in a line · uses 1 arrow",
    };
  }
  return {
    name: "Whirlwind Cleave",
    epCost: 54,
    cooldown: 5,
    kind: "cleave",
    damageMult: 2.0,
    range: twoH ? 64 : 36,
    aoeRadius: twoH ? 92 : 46,
    icon: "./hud/ab-cleave.png",
    description: twoH ? "Broad 2H sweeping cleave (2× radius)" : "Sweeping cleave around the Bot",
  };
}

export function getItemIcon(id: string): string | undefined {
  return ITEMS[id]?.icon ?? LOOT[id]?.icon ?? CHESTS[id]?.frames[0];
}

export function isStackableItem(id: string): boolean {
  return isLoot(id) || isChest(id);
}

const ARMOR_SLOT_ORDER: Partial<Record<EquipSlot, number>> = {
  head: 0, shoulders: 1, chest: 2, gloves: 3, pants: 4, boots: 5, back: 6, wings: 7,
};
const CHEST_SORT_RANK: Record<string, number> = {
  "chest-prismatic": 0,
  "chest-red": 1,
  "chest-iron": 2,
  "chest-wooden": 3,
  "crate-abyssal": 4,
  "crate-golden": 5,
  "crate-iron": 6,
  "crate-wooden": 7,
  "pack-3": 8,
  "pack-2": 9,
  "pack-1": 10,
  "pack-0": 11,
};

function bagSortTuple(id: string): [number, number, number, string] {
  const loot = LOOT[id];
  if (loot) {
    if (loot.unlockAbility) return [0, 0, 0, loot.name];
    if (loot.arrowStar !== undefined) {
      return [3, 0, -(loot.arrowBonusDmg ?? 0) * 10 - loot.arrowStar, loot.name];
    }
    if (loot.grantGrace) return [1, 0, 0, loot.name];
    if (loot.isEnchantMat) return [1, 1, -loot.sellPrice, loot.name];
    if (loot.isFood && !loot.cookable) return [5, 0, -(loot.healHp ?? 0), loot.name];
    if (loot.isDrink) return [5, 1, -(loot.restoreEp ?? 0), loot.name];
    if (loot.isFood && loot.cookable) return [5, 2, -(loot.healHp ?? 0), loot.name];
    if (loot.isFuel) return [6, 0, 0, loot.name];
    if (loot.isKindling) return [6, 1, 0, loot.name];
    if (loot.isBait) return [6, 2, -(loot.baitPower ?? 0), loot.name];
    if (loot.isCraftMat) return [7, -1, 0, loot.name];
    if (loot.powerBoostSec || loot.speedBoostSec || loot.healHp || loot.restoreEp) return [5, 3, -loot.sellPrice, loot.name];
    return [7, 0, -loot.sellPrice, loot.name];
  }
  if (CHESTS[id]) return [2, CHEST_SORT_RANK[id] ?? 3, 0, CHESTS[id].name];
  const item = ITEMS[id];
  if (item) {
    if (item.category === "weapon") return [3, item.noStar ? -9 : -10 - item.star, -item.price, item.name];
    return [4, ARMOR_SLOT_ORDER[item.slot] ?? 9, -item.star * 1000 - item.price, item.name];
  }
  return [9, 0, 0, id];
}

const sortTupleCache = new Map<string, readonly [number, number, number, string]>();

export function bagSortCompare(a: string, b: string): number {
  if (a === b) return 0;
  let ta = sortTupleCache.get(a);
  if (!ta) { ta = bagSortTuple(a); sortTupleCache.set(a, ta); }
  let tb = sortTupleCache.get(b);
  if (!tb) { tb = bagSortTuple(b); sortTupleCache.set(b, tb); }
  if (ta[0] !== tb[0]) return ta[0] - tb[0];
  if (ta[1] !== tb[1]) return ta[1] - tb[1];
  if (ta[2] !== tb[2]) return ta[2] - tb[2];
  return ta[3].localeCompare(tb[3]);
}

const ARMOR_KEYS = ["head", "shoulders", "chest", "hands", "pants", "boots"] as const;
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const armorId = (grade: "cloth" | "leather" | "metal", star: 0 | 1 | 2 | 3) =>
  `${grade}-${pick(ARMOR_KEYS)}-${star}`;
const clothId = (star: 0 | 1 | 2 | 3) => armorId("cloth", star);
const leatherId = (star: 0 | 1 | 2 | 3) => armorId("leather", star);
const metalId = (star: 0 | 1 | 2 | 3) => armorId("metal", star);
const WEAPON_IDS_BY_STAR: readonly (readonly string[])[] = ([0, 1, 2, 3] as const).map(star =>
  Object.values(WEAPON_ITEMS)
    .filter(w => !w.noStar && !w.isFishingRod && !w.isLuckyCharmFish && w.star === star)
    .map(w => w.id)
);
const weaponId = (star: 0 | 1 | 2 | 3) => pick(WEAPON_IDS_BY_STAR[star]);

/** Base Chaos Gem drop odds by Chest star (`0★ Wooden`, `1★ Iron`, `2★ Red`, `3★ Prismatic`). */
export const CHEST_CHAOS_GEM_CHANCE = [0.02, 0.055, 0.14, 0.32] as const;

/** Base Chaos Gem drop odds by unqueued/roadside Loot Bag star (`0★ Forager` = 0%, `1★..3★` tougher bags). */
export const PACK_CHAOS_GEM_CHANCE = [0, 0.014, 0.045, 0.11] as const;

/**
 * Bosses ALWAYS drop 1..3 Chaos Gems (guaranteed >= 1, capped at 3),
 * with tougher bosses (`bossToughness01` in 0..1) having higher odds to roll 2 or 3.
 */
export function rollBossChaosGemCount(bossToughness01: number, rareFindMult = 1): 1 | 2 | 3 {
  const t = Math.max(0, Math.min(1, bossToughness01));
  const luckScale = 1 + Math.min(0.45, Math.max(0, rareFindMult - 1) * 0.18);
  let count: 1 | 2 | 3 = 1;
  const p2 = Math.min(0.82, (0.24 + 0.42 * t) * luckScale);
  if (Math.random() < p2) {
    count = 2;
    const p3 = Math.min(0.65, (0.24 + 0.34 * t) * luckScale);
    if (Math.random() < p3) count = 3;
  }
  return count;
}

export function openChest(chestId: string, ctx?: DiscoveryCtx): { items: string[]; gold: number } {
  const chest = CHESTS[chestId];
  if (!chest) return { items: [], gold: 0 };
  const luckMult = Math.max(1, ctx?.luckMult ?? 1);
  const luckBias = Math.min(0.18, (luckMult - 1) * 0.12);
  const r = Math.min(0.999, Math.random() + luckBias * (1 - Math.random()));
  let items: string[] = [];
  let gold = 0;
  if (chest.tier === "crate-wooden") {
    gold = 5 + Math.floor(Math.random() * 7);
    const baitCount = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < baitCount; i++) items.push(rollBaitVariant(Math.random() < 0.72 ? "loot-bait-worm" : "loot-bait-hopper"));
    items.push(pick(["loot-iron-ore", "loot-wood-scraps", "loot-stone", "loot-firewood"]));
    if (Math.random() < 0.42) items.push(...Array<string>(4).fill("ammo-arrow-0"));
    if (Math.random() < 0.22) items.push(Math.random() < 0.25 ? "weapon-rod-0" : (Math.random() < 0.45 ? leatherId(0) : clothId(0)));
    if (Math.random() < 0.02 * luckMult) items.push("loot-chaos-gem");
    return { items, gold };
  }
  if (chest.tier === "crate-iron") {
    gold = 12 + Math.floor(Math.random() * 11);
    const baitCount = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < baitCount; i++) items.push(rollBaitVariant(Math.random() < 0.65 ? "loot-bait-hopper" : "loot-bait-glowgrub"));
    items.push(pick(["loot-iron-ore", "loot-iron-ingot", "loot-coal"]));
    if (Math.random() < 0.45) items.push(Math.random() < 0.22 ? "weapon-rod-1" : (Math.random() < 0.5 ? leatherId(1) : Math.random() < 0.7 ? metalId(0) : weaponId(1)));
    if (Math.random() < 0.30) items.push(...Array<string>(2 + Math.floor(Math.random() * 2)).fill("loot-gold-shot"));
    if (Math.random() < 0.05 * luckMult) items.push("loot-chaos-gem");
    return { items, gold };
  }
  if (chest.tier === "crate-golden") {
    gold = 25 + Math.floor(Math.random() * 18);
    const baitCount = 2;
    for (let i = 0; i < baitCount; i++) items.push(rollBaitVariant(Math.random() < 0.62 ? "loot-bait-glowgrub" : "loot-bait-dragonfly"));
    items.push(pick(["loot-gold-ore", "loot-bronze", "loot-gold-dust"]));
    if (Math.random() < 0.55) items.push("loot-aether-quartz");
    items.push(Math.random() < 0.20 ? "weapon-rod-2" : (Math.random() < 0.5 ? metalId(2) : Math.random() < 0.75 ? leatherId(2) : weaponId(2)));
    if (Math.random() < 0.40) items.push(...Array<string>(3 + Math.floor(Math.random() * 3)).fill("loot-gold-shot"));
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.08 * luckMult) items.push(art);
    if (Math.random() < 0.08 * luckMult) items.push("loot-grace-feather");
    if (Math.random() < 0.12 * luckMult) items.push("loot-chaos-gem");
    return { items, gold };
  }
  if (chest.tier === "crate-abyssal") {
    gold = 48 + Math.floor(Math.random() * 28);
    const baitCount = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < baitCount; i++) items.push(rollBaitVariant("loot-bait-dragonfly"));
    items.push("loot-bronze", "loot-aether-quartz", ...Array<string>(6).fill("loot-gold-shot"));
    items.push(Math.random() < 0.18 ? "weapon-rod-3" : (Math.random() < 0.55 ? metalId(3) : leatherId(3)));
    if (Math.random() < 0.16 * luckMult) {
      items.push(pick(["back-cape-2", "back-cloak-2", "back-mantle-2", "wings-seraph-1", "wings-astral-1", "wings-abyss-1"]));
    }
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.18 * luckMult) items.push(art);
    if (Math.random() < 0.16 * luckMult) items.push("loot-grace-feather");
    if (Math.random() < 0.28 * luckMult) items.push("loot-chaos-gem");
    return { items, gold };
  }
  if (chest.tier === "wooden") {
    if (r < 0.1) { items = []; gold = 0; }
    else if (r < 0.65) { items = [Math.random() < 0.18 ? leatherId(0) : clothId(0)]; gold = 1; }
    else if (r < 0.85) { items = [Math.random() < 0.2 ? leatherId(0) : clothId(1)]; gold = 2; }
    else if (r < 0.96) { items = [weaponId(Math.random() < 0.76 ? 0 : Math.random() < 0.9 ? 1 : 2)]; gold = 2; }
    else { items = [r < 0.985 ? (Math.random() < 0.35 ? leatherId(1) : clothId(2)) : clothId(3)]; gold = 3; }
    if (Math.random() < 0.48) items.push(Math.random() < 0.62 ? "loot-firewood" : "loot-dry-grass");
    if (Math.random() < 0.35) items.push("loot-stone");
    if (Math.random() < 0.25) items.push("loot-feather", "loot-feather");
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.008 * luckMult) items.push(art);
    if (Math.random() < 0.008 * luckMult) items.push("loot-grace-feather");
    if (Math.random() < CHEST_CHAOS_GEM_CHANCE[0] * luckMult) items.push("loot-chaos-gem");
    return { items, gold };
  }
  if (chest.tier === "iron") {
    if (r < 0.45) {
      const g = Math.random();
      items = [g < 0.14 ? metalId(0) : g < 0.56 ? leatherId(Math.random() < 0.55 ? 0 : 1) : clothId(Math.random() < 0.45 ? 0 : 1)];
      gold = 2;
    }
    else if (r < 0.78) { items = [weaponId(Math.random() < 0.55 ? 0 : 1)]; gold = 3; }
    else if (r < 0.93) { items = [Math.random() < 0.48 ? leatherId(1) : clothId(1), Math.random() < 0.5 ? (Math.random() < 0.3 ? metalId(0) : clothId(1)) : weaponId(1)]; gold = 3; }
    else { items = [Math.random() < 0.65 ? (Math.random() < 0.35 ? metalId(1) : Math.random() < 0.7 ? leatherId(1) : clothId(2)) : weaponId(2)]; gold = 4; }
    if (Math.random() < 0.52) items.push(Math.random() < 0.65 ? "loot-firewood" : "loot-dry-grass");
    if (Math.random() < 0.4) items.push(Math.random() < 0.4 ? "loot-iron-ore" : Math.random() < 0.7 ? "loot-stone" : "loot-metal-scraps");
    if (Math.random() < 0.28) items.push("loot-feather", "loot-feather");
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.02 * luckMult) items.push(art);
    if (Math.random() < 0.018 * luckMult) items.push("loot-grace-feather");
    if (Math.random() < CHEST_CHAOS_GEM_CHANCE[1] * luckMult) items.push("loot-chaos-gem");
    if (Math.random() < 0.16 * luckMult) items.push(...Array<string>(3 + Math.floor(Math.random() * 3)).fill("loot-gold-shot"));
    return { items, gold };
  }
  if (chest.tier === "pack-0") {
    const featherQty = 10 + Math.floor(Math.random() * 11);
    items = [...Array<string>(featherQty).fill("loot-feather"), pick(["loot-raw-chicken", "loot-egg", "loot-pork-chop"])];
    if (Math.random() < 0.4) items.push("loot-dry-grass");
    return { items, gold: 0 };
  }
  if (chest.tier === "pack-1") {
    items = [pick(["loot-wolf-meat", "loot-cow-milk", "loot-slime-gel", "loot-spider-silk"])];
    if (Math.random() < 0.5) items.push("loot-feather", "loot-feather");
    if (Math.random() < 0.35) items.push("loot-stone");
    if (Math.random() < PACK_CHAOS_GEM_CHANCE[1] * luckMult) items.push("loot-chaos-gem");
    return { items, gold: 0 };
  }
  if (chest.tier === "pack-2") {
    items = [pick(["loot-boar-tusk", "loot-shroom-cap"]), "loot-wolf-meat"];
    if (Math.random() < 0.45) items.push("loot-firewood");
    if (Math.random() < PACK_CHAOS_GEM_CHANCE[2] * luckMult) items.push("loot-chaos-gem");
    return { items, gold: 4 };
  }
  if (chest.tier === "pack-3") {
    items = ["loot-bear-fur", pick(["loot-shroom-cap", "loot-boar-tusk"])];
    if (Math.random() < 0.35) items.push("loot-bronze");
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.14 * luckMult) items.push(art);
    if (Math.random() < 0.12 * luckMult) items.push("loot-grace-feather");
    if (Math.random() < PACK_CHAOS_GEM_CHANCE[3] * luckMult) items.push("loot-chaos-gem");
    return { items, gold: 16 };
  }
  if (chest.tier === "red") {
    if (r < 0.4) { items = [Math.random() < 0.45 ? leatherId(1) : Math.random() < 0.7 ? metalId(0) : clothId(2)]; gold = 3; }
    else if (r < 0.72) { items = [Math.random() < 0.45 ? leatherId(2) : Math.random() < 0.75 ? metalId(1) : clothId(2)]; gold = 4; }
    else if (r < 0.88) { items = [Math.random() < 0.5 ? leatherId(1) : metalId(1), weaponId(Math.random() < 0.62 ? 1 : Math.random() < 0.85 ? 2 : 3)]; gold = 4; }
    else { items = [Math.random() < 0.45 ? metalId(2) : Math.random() < 0.8 ? leatherId(2) : clothId(3)]; gold = 5; }
    if (Math.random() < 0.55) {
      items.push("loot-firewood");
      if (Math.random() < 0.45) items.push("loot-dry-grass");
    }
    if (Math.random() < 0.3) items.push("loot-feather", "loot-feather", "loot-feather");
    if (Math.random() < 0.26) items.push(Math.random() < 0.55 ? "loot-bronze" : "loot-iron-ore");
    if (Math.random() < 0.22) items.push("loot-aether-quartz");
    if (Math.random() < 0.12 * luckMult) {
      items.push(pick(["back-cape-1", "back-cloak-1", "back-mantle-1", "back-quiver-1", "back-pack-1"]));
    }
    if (Math.random() < 0.2) items.push(...Array<string>(5).fill("ammo-arrow-1"));
    const art = pickDiscoverableArtifact(ctx);
    if (art && Math.random() < 0.04 * luckMult) items.push(art);
    if (Math.random() < 0.035 * luckMult) items.push("loot-grace-feather");
    if (Math.random() < CHEST_CHAOS_GEM_CHANCE[2] * luckMult) items.push("loot-chaos-gem");
    if (Math.random() < 0.28 * luckMult) items.push(...Array<string>(4 + Math.floor(Math.random() * 4)).fill("loot-gold-shot"));
    return { items, gold };
  }
  if (r < 0.38) {
    items = [Math.random() < 0.5 ? metalId(2) : leatherId(2), Math.random() < 0.4 ? weaponId(2) : (Math.random() < 0.5 ? leatherId(2) : metalId(2))];
    gold = 6;
  }
  else if (r < 0.78) { items = [Math.random() < 0.35 ? weaponId(3) : (Math.random() < 0.55 ? metalId(3) : leatherId(3))]; gold = 8; }
  else { items = [Math.random() < 0.55 ? metalId(3) : leatherId(3), Math.random() < 0.5 ? weaponId(2) : (Math.random() < 0.5 ? metalId(2) : leatherId(2))]; gold = 10; }
  if (Math.random() < 0.6) items.push("loot-firewood", "loot-firewood");
  if (Math.random() < 0.52) items.push(Math.random() < 0.5 ? "loot-gold-ore" : "loot-bronze");
  if (Math.random() < 0.42) items.push("loot-aether-quartz");
  if (Math.random() < 0.22 * luckMult) {
    items.push(pick(["back-cape-2", "back-cloak-2", "back-mantle-2", "back-quiver-2", "back-pack-2", "back-cape-3", "back-mantle-3"]));
  }
  if (Math.random() < 0.14 * luckMult) {
    items.push(pick(["wings-seraph-1", "wings-abyss-1", "wings-astral-1", "wings-seraph-2", "wings-abyss-2", "wings-astral-2"]));
  }
  const art = pickDiscoverableArtifact(ctx);
  if (art && Math.random() < 0.28 * luckMult) items.push(art);
  if (Math.random() < 0.22 * luckMult) items.push("loot-grace-feather");
  if (Math.random() < CHEST_CHAOS_GEM_CHANCE[3] * luckMult) items.push("loot-chaos-gem");
  if (Math.random() < 0.45 * luckMult) items.push(...Array<string>(6 + Math.floor(Math.random() * 5)).fill("loot-gold-shot"));
  return { items, gold };
}

const CLOTH_SCRAP_IDS = ["loot-scraps", "loot-scraps-2", "loot-scraps-3"] as const;

export function hasWoodenHaft(itemId: string): boolean {
  return (
    itemId.startsWith("weapon-axe-") ||
    itemId.startsWith("weapon-hammer-") ||
    itemId.startsWith("weapon-spear-") ||
    itemId.startsWith("weapon-mace-") ||
    itemId === "weapon-hatchet" ||
    itemId === "weapon-pickaxe" ||
    itemId.startsWith("weapon-rod-")
  );
}

export function rollDestroyedScrapId(itemId: string): string {
  const mat = ITEMS[itemId]?.material ?? "cloth";
  if (mat === "metal") return "loot-metal-scraps";
  if (mat === "stone") return "loot-stone";
  if (mat === "leather") return "loot-leather-scraps";
  if (mat === "wood") return "loot-wood-scraps";
  return pick(CLOTH_SCRAP_IDS);
}

const BANDIT_WEAPONS_LOW = [
  "weapon-club-0", "weapon-shank-0", "weapon-bow-0", "weapon-hammer-0",
  "weapon-mace-0", "weapon-axe-0", "weapon-sword-0", "weapon-spear-0",
] as const;
const BANDIT_WEAPONS_HIGH = [
  "weapon-club-1", "weapon-shank-1", "weapon-hammer-1", "weapon-mace-1",
  "weapon-axe-1", "weapon-sword-1", "weapon-spear-1",
] as const;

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
  const targetPieces = Math.min(6, Math.max(1, Math.round(1 + s * 4.5 + (Math.random() - 0.5) * 1.2)));
  const pool = [...CLOTH_SPECS].sort(() => Math.random() - 0.5).slice(0, targetPieces);
  for (const spec of pool) {
    const gr = Math.random();
    const grade: "cloth" | "leather" | "metal" =
      s >= 0.7 && gr < 0.42 ? "metal" : s >= 0.35 && gr < 0.78 ? "leather" : "cloth";
    equipped[spec.slot] = `${grade}-${spec.key}-${rollStar()}`;
  }
  if (Math.random() < 0.78 + s * 0.22) {
    const useHigh = s >= 0.45 && Math.random() < (s - 0.25) * 0.9;
    equipped.weapon1 = useHigh ? pick(BANDIT_WEAPONS_HIGH) : pick(BANDIT_WEAPONS_LOW);
  }
  return equipped;
}

const ENCHANT_SELL_MULT = [1, 1.35, 1.80, 2.50] as const;

export function getSellPrice(id: string, enchant: EnchantLevel = 0, quality: Quality = 1): number {
  const item = ITEMS[id];
  if (item) {
    const mult = ENCHANT_SELL_MULT[enchant] ?? 1;
    return Math.max(1, Math.round(item.sellPrice * mult * qualityMult(quality)));
  }
  return Math.max(1, Math.round((CHESTS[id]?.sellPrice ?? LOOT[id]?.sellPrice ?? 1) * qualityMult(quality)));
}

export function getItemPrice(id: string): number {
  return ITEMS[id]?.price ?? CHESTS[id]?.price ?? LOOT[id]?.price ?? 10;
}

export function rollShopStock(tab: ShopCategory, count = 6, ctx?: DiscoveryCtx): string[] {
  if (tab === "misc") {
    const pool = [
      "loot-firewood", "loot-firewood", "loot-dry-grass", "loot-lard", "loot-lard", "loot-gold-shot", "loot-gold-shot",
      "loot-bait-worm", "loot-bait-worm", "loot-cow-milk", "loot-pork-cooked-2", "loot-wolf-cooked-2", "loot-slime-gel", "loot-feather",
      "loot-raw-hide", "loot-coal", "loot-iron-ore", "loot-bronze", "ammo-arrow-0", "ammo-arrow-1", "chest-wooden", "chest-wooden",
    ];
    const items = Array.from({ length: count }, () => pick(pool));
    const luckMult = Math.max(1, ctx?.luckMult ?? 1);
    const usedSlots = new Set<number>();
    // Reliable Gold Shot 5-pack availability at Goblin Trader
    if (count > 0 && !items.includes("loot-gold-shot") && Math.random() < 0.68) {
      const idx = Math.floor(Math.random() * count);
      items[idx] = "loot-gold-shot";
      usedSlots.add(idx);
    }
    // Offer Miner's Pickaxe regularly in MISC so players can unlock Ore Mining even without a lucky roadside rock
    if (count > 0 && !ctx?.bag.has("weapon-pickaxe") && Math.random() < 0.24 && usedSlots.size < count) {
      let idx = Math.floor(Math.random() * count);
      while (usedSlots.has(idx) && usedSlots.size < count) idx = (idx + 1) % count;
      items[idx] = "weapon-pickaxe";
      usedSlots.add(idx);
    }
    // Offer Improvised Willow Rod & Worm Bait in MISC for anglers
    if (count > 0 && !ctx?.bag.has("weapon-rod-0") && Math.random() < 0.26 && usedSlots.size < count) {
      let idx = Math.floor(Math.random() * count);
      while (usedSlots.has(idx) && usedSlots.size < count) idx = (idx + 1) % count;
      items[idx] = "weapon-rod-0";
      usedSlots.add(idx);
    }
    // Occasional 1★ Ironbound or 2★ Red & Gold Chest (never 3★ Prismatic) at fair non-arbitrage pricing
    if (count > 0 && Math.random() < 0.14 * luckMult && usedSlots.size < count) {
      let idx = Math.floor(Math.random() * count);
      while (usedSlots.has(idx) && usedSlots.size < count) idx = (idx + 1) % count;
      items[idx] = Math.random() < 0.75 ? "chest-iron" : "chest-red";
      usedSlots.add(idx);
    }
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
      usedSlots.add(idx);
    }
    if (count > 0 && Math.random() < 0.16 * luckMult) {
      let idx = Math.floor(Math.random() * count);
      while (usedSlots.has(idx) && usedSlots.size < count) idx = (idx + 1) % count;
      items[idx] = "loot-lantern";
      usedSlots.add(idx);
    }
    if (count > 0 && Math.random() < 0.12 * luckMult && usedSlots.size < count) {
      let idx = Math.floor(Math.random() * count);
      while (usedSlots.has(idx) && usedSlots.size < count) idx = (idx + 1) % count;
      items[idx] = "loot-chaos-gem";
      usedSlots.add(idx);
    }
    return items;
  }
  const luckMult = Math.max(1, ctx?.luckMult ?? 1);
  const luckShift = Math.min(1, (luckMult - 1) * 0.45);
  const starWeights = [
    0.52 - 0.18 * luckShift,
    0.30 + 0.04 * luckShift,
    0.14 + 0.09 * luckShift,
    0.04 + 0.05 * luckShift,
  ];
  const byStar: ItemDef[][] = [[], [], [], []];
  for (const item of Object.values(ITEMS)) {
    if (item.category !== tab) continue;
    if (tab === "weapon" && (item.noStar || item.isFishingRod || item.isLuckyCharmFish)) continue;
    // Wings & long/grand 2★–3★ Capes are earned from Bosses, Rare Monsters, Events, or arcane Crafting — never ordinary Trader stock.
    if (item.slot === "wings") continue;
    if (item.backKind === "cape" && item.star >= 2) continue;
    byStar[item.star].push(item);
  }
  const activeStars = ([0, 1, 2, 3] as const).filter(s => byStar[s].length > 0);
  if (activeStars.length === 0) return [];
  const totalWeight = activeStars.reduce<number>((sum, s) => sum + starWeights[s], 0);
  const pickWeightedItem = (): string => {
    let roll = Math.random() * totalWeight;
    let chosenStar: 0 | 1 | 2 | 3 = activeStars[activeStars.length - 1];
    for (const s of activeStars) {
      roll -= starWeights[s];
      if (roll <= 0) {
        chosenStar = s;
        break;
      }
    }
    const bucket = byStar[chosenStar];
    if (tab === "armor") {
      const gw: Record<"cloth" | "leather" | "metal", number> = {
        cloth: 1.0,
        leather: 0.68 + 0.15 * luckShift,
        metal: 0.36 + 0.22 * luckShift,
      };
      const slotWeight = (it: ItemDef) => (it.slot === "wings" ? 0.14 : it.slot === "back" ? 0.42 : 1.0);
      let totalG = 0;
      for (const it of bucket) totalG += gw[it.grade] * slotWeight(it);
      let gr = Math.random() * totalG;
      for (const it of bucket) {
        gr -= gw[it.grade] * slotWeight(it);
        if (gr <= 0) return it.id;
      }
    }
    return pick(bucket).id;
  };
  return Array.from({ length: count }, pickWeightedItem);
}

/** Quality scales crafted gear separately from star and enchant. */
export function getEnchantedItemStats(itemId: string, enchant: EnchantLevel = 0, quality: Quality = 1): Required<ItemStats> & { flatDmgBonus: number } {
  const st = getBaseEnchantedItemStats(itemId, enchant);
  const item = ITEMS[itemId];
  if (quality === 1 || !item || item.isLuckyCharmFish) return st;
  // Scale the base contribution, not the enchant bonus; both remain independent.
  const base = getBaseEnchantedItemStats(itemId);
  for (const k of ["hp", "ep", "power", "speed", "energy", "luck"] as const) {
    st[k] += qualityStat(base[k], quality) - base[k];
  }
  if (item.category === "weapon" && !isGatheringTool(itemId)) st.flatDmgBonus += [0,1,2,4][quality - 1];
  return st;
}

export function sumEquipmentStats(
  equipped: EquippedMap,
  enchants?: EquippedEnchantsMap,
  qualities?: EquippedQualityMap
): Required<ItemStats> & { flatDmgBonus: number } {
  let hp = 0, ep = 0, power = 0, speed = 0, energy = 0, luck = 0, flatDmgBonus = 0;
  for (const [slot, id] of Object.entries(equipped) as [EquipSlot, string | undefined][]) {
    if (!id || !ITEMS[id]) continue;
    const lvl = enchants?.[slot] ?? 0;
    const st = getEnchantedItemStats(id, lvl, qualities?.[slot] ?? 1);
    hp += st.hp;
    ep += st.ep;
    power += st.power;
    speed += st.speed;
    energy += st.energy;
    luck += st.luck;
    flatDmgBonus += st.flatDmgBonus;
  }
  return { hp, ep, power, speed, energy, luck, flatDmgBonus };
}

export interface CombinableGroup {
  itemId: string;
  enchant: EnchantLevel;
  quality: Quality;
  bagUids: number[];
  equippedSlots: EquipSlot[];
}

const EQUIP_COMBINE_ORDER: readonly EquipSlot[] = [
  "weapon1", "weapon2", "head", "shoulders", "chest", "gloves", "pants", "boots", "back", "wings",
];

/** Any 3 items with the exact same itemId AND exact same enchant level (+0..+3) can combine regardless of craftsmanship quality; output quality averages the 3 items, rounded down. */
export function findCombinableGroups(
  bag: Bag,
  equipped: EquippedMap = {},
  equippedEnchants?: EquippedEnchantsMap,
  equippedQualities?: EquippedQualityMap
): CombinableGroup[] {
  const byKey = new Map<
    string,
    {
      itemId: string;
      enchant: EnchantLevel;
      bagItems: { uid: number; quality: Quality }[];
      equippedItems: { slot: EquipSlot; quality: Quality }[];
    }
  >();
  const ensure = (id: string, enchant: EnchantLevel) => {
    const key = `${id}+${enchant}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = { itemId: id, enchant, bagItems: [], equippedItems: [] };
      byKey.set(key, entry);
    }
    return entry;
  };
  for (const slot of EQUIP_COMBINE_ORDER) {
    const id = equipped[slot];
    if (id && ITEMS[id]?.nextId) {
      const ench: EnchantLevel = equippedEnchants?.[slot] ?? 0;
      ensure(id, ench).equippedItems.push({ slot, quality: equippedQualities?.[slot] ?? 1 });
    }
  }
  for (const slot of bag.slots) {
    if (ITEMS[slot.id]?.nextId) {
      ensure(slot.id, getSlotEnchant(slot.meta)).bagItems.push({ uid: slot.uid, quality: getQuality(slot.meta) });
    }
  }
  const groups: CombinableGroup[] = [];
  for (const entry of byKey.values()) {
    // Prefer higher-quality items first when forming groups of 3 from 4+ duplicates.
    entry.bagItems.sort((a, b) => b.quality - a.quality || a.uid - b.uid);
    let eqIdx = 0;
    let bagIdx = 0;
    while (entry.equippedItems.length - eqIdx + (entry.bagItems.length - bagIdx) >= 3) {
      const eqTake = Math.min(2, entry.equippedItems.length - eqIdx);
      const bagTake = 3 - eqTake;
      if (entry.bagItems.length - bagIdx < bagTake) break;
      const eqSlice = entry.equippedItems.slice(eqIdx, eqIdx + eqTake);
      const bagSlice = entry.bagItems.slice(bagIdx, bagIdx + bagTake);
      const qs: Quality[] = [...eqSlice.map(x => x.quality), ...bagSlice.map(x => x.quality)];
      groups.push({
        itemId: entry.itemId,
        enchant: entry.enchant,
        quality: averageCombinedQuality(qs[0] ?? 1, qs[1] ?? 1, qs[2] ?? 1),
        equippedSlots: eqSlice.map(x => x.slot),
        bagUids: bagSlice.map(x => x.uid),
      });
      eqIdx += eqTake;
      bagIdx += bagTake;
    }
  }
  return groups;
}

/** Guardrail #4 & Auto-Sell safety: never mark or auto-sell unopened Chests/Packs, Grace, or un-unlocked HUD Relics. */
export function isProtectedFromAutoSell(
  id: string,
  unlocked?: Partial<Record<HudArtifactKey, boolean>>
): boolean {
  if (isChest(id)) return true;
  const loot = LOOT[id];
  if (!loot) return false;
  if (loot.grantGrace) return true;
  if (loot.isEnchantMat) return true;
  if (loot.isLantern || loot.isGoldShot) return true;
  if (loot.unlockAbility && !unlocked?.[loot.unlockAbility]) return true;
  return false;
}

export function combineThree(
  bag: Bag, itemId: string, equipped: EquippedMap = {}, preferredBagUid?: number,
  equippedEnchants?: EquippedEnchantsMap, targetEnchant?: EnchantLevel,
  equippedQualities?: EquippedQualityMap, _targetQuality?: Quality
): { created: string; autoEquipped: boolean; equippedSlot?: EquipSlot; createdUid?: number; enchant: EnchantLevel; quality: Quality } | null {
  const next = ITEMS[itemId]?.nextId;
  if (!next) return null;
  const pref = preferredBagUid === undefined ? undefined : bag.findByUid(preferredBagUid);
  const wantEnchant = targetEnchant ?? (pref ? getSlotEnchant(pref.meta) : undefined);
  const groups = findCombinableGroups(bag, equipped, equippedEnchants, equippedQualities);
  const matching = groups.filter(g => g.itemId === itemId && (wantEnchant === undefined || g.enchant === wantEnchant));
  const group =
    (pref ? matching.find(g => g.bagUids.includes(pref.uid)) : undefined) ??
    matching[0];
  if (!group) return null;
  const { enchant } = group;
  const equippedSlots = group.equippedSlots;
  const bagMatches = [...group.bagUids];
  if (pref?.id === itemId && getSlotEnchant(pref.meta) === enchant && !bagMatches.includes(pref.uid) && bagMatches.length > 0) {
    bagMatches[bagMatches.length - 1] = pref.uid;
  }
  const usedQualities: Quality[] = [
    ...equippedSlots.map(s => equippedQualities?.[s] ?? 1),
    ...bagMatches.map(uid => getQuality(bag.findByUid(uid)?.meta)),
  ];
  const quality = averageCombinedQuality(usedQualities[0] ?? 1, usedQualities[1] ?? 1, usedQualities[2] ?? 1);
  const meta = withQuality(withEnchantMeta(undefined, enchant), quality);
  if (equippedSlots.length > 0) {
    for (const uid of bagMatches) bag.removeByUid(uid, 1);
    const primarySlot = equippedSlots[0];
    equipped[primarySlot] = next;
    if (equippedEnchants) {
      if (enchant > 0) equippedEnchants[primarySlot] = enchant; else delete equippedEnchants[primarySlot];
    }
    if (equippedQualities) {
      if (quality > 1) equippedQualities[primarySlot] = quality; else delete equippedQualities[primarySlot];
    }
    for (const slot of equippedSlots.slice(1)) {
      delete equipped[slot];
      if (equippedEnchants) delete equippedEnchants[slot];
      if (equippedQualities) delete equippedQualities[slot];
    }
    if (ITEMS[next]?.twoHanded && equipped.weapon2 && primarySlot === "weapon1") {
      bag.add(equipped.weapon2, 1, withQuality(withEnchantMeta(undefined, equippedEnchants?.weapon2 ?? 0), equippedQualities?.weapon2 ?? 1));
      delete equipped.weapon2;
      if (equippedEnchants) delete equippedEnchants.weapon2;
      if (equippedQualities) delete equippedQualities.weapon2;
    }
    return { created: next, autoEquipped: true, equippedSlot: primarySlot, enchant, quality };
  }
  const createdUid = bag.replaceByUid(bagMatches[0], next, meta) ?? undefined;
  bag.removeByUid(bagMatches[1], 1); bag.removeByUid(bagMatches[2], 1);
  return { created: next, autoEquipped: false, createdUid, enchant, quality };
}

/** Draw a simple 32x32 pixel-art prototype icon onto a 32x32 canvas context when an icon PNG is missing. */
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
      if (star >= 2) { ctx.fillStyle = dark; ctx.fillRect(x + 1, 16, w - 2, 1); }
      if (star >= 3) { ctx.fillStyle = light; ctx.fillRect(x + 1, 10 + h - 3, w - 2, 2); }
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
    if (star >= 2) { ctx.fillStyle = dark; ctx.fillRect(9, 19, 14, 2); }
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

  if (item.slot === "back" || item.slot === "wings") {
    ctx.fillStyle = dark;
    ctx.fillRect(6, 4, 20, 24);
    ctx.fillStyle = mid;
    ctx.fillRect(8, 6, 16, 20);
    ctx.fillStyle = light;
    ctx.fillRect(10, 8, 12, 5);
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

  if (item.id.startsWith("weapon-bow")) {
    // Curved bow matching `weapon-bow.png` orientation: outward belly toward top-left, middle leather riser at (11, 11).
    ctx.strokeStyle = "rgba(218, 210, 192, 0.78)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4.5, 27.5);
    ctx.lineTo(27.5, 4.5);
    ctx.stroke();

    const arcPts: readonly [number, number][] = [
      [3, 28], [4, 25], [5, 22], [6, 19], [7, 16], [9, 13], [11, 11],
      [13, 9], [16, 7], [19, 6], [22, 5], [25, 4], [28, 3],
    ];
    ctx.fillStyle = dark;
    for (const [px, py] of arcPts) ctx.fillRect(px - 1, py - 1, 4, 4);
    ctx.fillStyle = mid;
    for (const [px, py] of arcPts) ctx.fillRect(px, py, 2, 2);
    ctx.fillStyle = light;
    for (let i = 2; i < arcPts.length - 2; i++) {
      ctx.fillRect(arcPts[i][0], arcPts[i][1], 1, 1);
    }
    ctx.fillStyle = star >= 3 ? "#e0b458" : "#3b2616";
    ctx.fillRect(9, 9, 4, 4);
    if (star >= 1) {
      ctx.fillStyle = star >= 3 ? "#ffe078" : light;
      ctx.fillRect(2, 27, 2, 2);
      ctx.fillRect(27, 2, 2, 2);
    }
    if (star >= 2) {
      ctx.fillStyle = star >= 3 ? "#e0b458" : dark;
      ctx.fillRect(6, 17, 3, 2);
      ctx.fillRect(17, 6, 2, 3);
    }
    return;
  }

  ctx.fillStyle = dark;
  for (let i = 0; i < 20; i++) ctx.fillRect(6 + i, 24 - i, 4, 4);
  if (star >= 1) {
    ctx.fillRect(10, 17, 7, 3);
  }
  ctx.fillStyle = mid;
  for (let i = 0; i < 18; i++) ctx.fillRect(7 + i, 24 - i, 2, 2);
  ctx.fillStyle = light;
  for (let i = 6; i < 18 + Math.min(2, star); i++) ctx.fillRect(7 + i, 23 - i, 2, 2);
  if (star >= 2) {
    ctx.fillRect(11, 18, 5, 1);
  }
  if (star >= 3) {
    ctx.fillStyle = "#ffe078";
    ctx.fillRect(7, 24, 2, 2);
  }
}
