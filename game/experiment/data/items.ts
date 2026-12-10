import type { Bag } from "../bag";
import {
  CHESTS,
  type DiscoveryCtx,
  LOOT,
  isChest,
  isLoot,
  pickDiscoverableArtifact,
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
export type ItemMaterial = "cloth" | "leather" | "metal" | "rusty-metal" | "wood";
export type EquippedMap = Partial<Record<EquipSlot, string>>;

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
  price: number;
  sellPrice: number;
  sheet?: string;
  icon?: string;
  palette: [string, string, string];
  /** Two-handed weapons (bows) occupy both hands: W1 holds the item, W2 stays locked. */
  twoHanded?: boolean;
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

interface ClothSlotSpec {
  key: "head" | "shoulders" | "chest" | "hands" | "pants" | "boots";
  slot: EquipSlot;
  names: readonly [string, string, string, string];
  stats: readonly [ItemStats, ItemStats, ItemStats, ItemStats];
}

export const CLOTH_SPECS: readonly ClothSlotSpec[] = [
  {
    key: "head",
    slot: "head",
    names: ["Cloth Cap", "Cloth Helmet", "Thick Cloth Helmet", "Thick Padded Cloth Helmet"],
    stats: [{ hp: 6, ep: 4 }, { hp: 14, ep: 8 }, { hp: 26, ep: 14, power: 1, luck: 1 }, { hp: 46, ep: 24, power: 2, luck: 2 }],
  },
  {
    key: "shoulders",
    slot: "shoulders",
    names: ["Cloth Covers", "Cloth Guards", "Thick Cloth Guards", "Thick Padded Cloth Guards"],
    stats: [{ hp: 6, power: 1 }, { hp: 14, ep: 4, power: 2 }, { hp: 26, ep: 8, power: 3 }, { hp: 44, ep: 14, power: 5 }],
  },
  {
    key: "chest",
    slot: "chest",
    names: ["Cloth Shirt", "Cloth Tunic", "Thick Cloth Tunic", "Thick Padded Cloth Tunic"],
    stats: [{ hp: 12, ep: 4 }, { hp: 24, ep: 10 }, { hp: 44, ep: 18, power: 1, energy: 1 }, { hp: 76, ep: 30, power: 3, energy: 2 }],
  },
  {
    key: "hands",
    slot: "gloves",
    names: ["Cloth Wraps", "Cloth Gloves", "Thick Cloth Gloves", "Thick Padded Cloth Gloves"],
    stats: [{ hp: 5, speed: 1 }, { hp: 10, ep: 4, speed: 2 }, { hp: 20, ep: 8, power: 1, speed: 3 }, { hp: 40, ep: 14, power: 2, speed: 5 }],
  },
  {
    key: "pants",
    slot: "pants",
    names: ["Cloth Shorts", "Cloth Pants", "Thick Cloth Pants", "Thick Padded Cloth Pants"],
    stats: [{ hp: 8, ep: 2 }, { hp: 18, ep: 6, speed: 1 }, { hp: 34, ep: 12, speed: 2 }, { hp: 58, ep: 20, power: 1, speed: 3, luck: 1 }],
  },
  {
    key: "boots",
    slot: "boots",
    names: ["Cloth Straps", "Cloth Shoes", "Thick Cloth Shoes", "Thick Padded Cloth Shoes"],
    stats: [{ hp: 4, speed: 2 }, { hp: 10, ep: 4, speed: 3 }, { hp: 20, ep: 8, speed: 5 }, { hp: 36, ep: 14, speed: 7 }],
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
    id: "weapon-club-0", name: "Wooden Club", slot: "weapon1", category: "weapon", grade: "cloth", material: "wood",
    star: 0, nextId: "weapon-club-1", stats: { power: 4 }, price: 9, sellPrice: 3,
    icon: "./equipment/icons/weapon-club.png", palette: ["#b38756", "#805a34", "#4a321b"],
  },
  "weapon-club-1": {
    id: "weapon-club-1", name: "Reinforced Club", slot: "weapon1", category: "weapon", grade: "cloth", material: "wood",
    star: 1, stats: { power: 8, hp: 6 }, price: 20, sellPrice: 8,
    icon: "./equipment/icons/weapon-club-1.png", palette: ["#c29460", "#7c5838", "#4d4640"],
  },
  "weapon-shank-0": {
    id: "weapon-shank-0", name: "Rusty Shank", slot: "weapon1", category: "weapon", grade: "cloth", material: "rusty-metal",
    star: 0, nextId: "weapon-shank-1", stats: { power: 3, speed: 2 }, price: 10, sellPrice: 4,
    icon: "./equipment/icons/weapon-shank.png", palette: ["#b8b5ab", "#7e786e", "#463c33"],
  },
  "weapon-shank-1": {
    id: "weapon-shank-1", name: "Iron Dagger", slot: "weapon1", category: "weapon", grade: "leather", material: "metal",
    star: 1, stats: { power: 7, speed: 3, luck: 1 }, price: 22, sellPrice: 9,
    icon: "./equipment/icons/weapon-dagger.png", palette: ["#cfd4d8", "#8b9299", "#4f3a27"],
  },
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
  "weapon-hammer-0": {
    id: "weapon-hammer-0", name: "Stone Hammer", slot: "weapon1", category: "weapon", grade: "cloth", material: "wood",
    star: 0, stats: { power: 6, hp: 8 }, price: 14, sellPrice: 6,
    icon: "./equipment/icons/weapon-hammer.png", palette: ["#b4b2a9", "#7c7a72", "#5a422b"],
  },
  "weapon-mace-0": {
    id: "weapon-mace-0", name: "Spiked Mace", slot: "weapon1", category: "weapon", grade: "leather", material: "metal",
    star: 1, stats: { power: 9, ep: 6 }, price: 24, sellPrice: 10,
    icon: "./equipment/icons/weapon-mace.png", palette: ["#aeb2b8", "#6f737a", "#523a24"],
  },
  "weapon-axe-0": {
    id: "weapon-axe-0", name: "Iron Hatchet", slot: "weapon1", category: "weapon", grade: "leather", material: "metal",
    star: 0, stats: { power: 5, speed: 1 }, price: 13, sellPrice: 5,
    icon: "./equipment/icons/weapon-axe.png", palette: ["#bfc3c7", "#7e848a", "#5b3e24"],
  },
  "weapon-sword-0": {
    id: "weapon-sword-0", name: "Shortsword", slot: "weapon1", category: "weapon", grade: "leather", material: "metal",
    star: 1, stats: { power: 8, speed: 2 }, price: 23, sellPrice: 9,
    icon: "./equipment/icons/weapon-sword.png", palette: ["#d0d4d8", "#8f959c", "#6c4b27"],
  },
  "weapon-spear-0": {
    id: "weapon-spear-0", name: "Iron Trident", slot: "weapon1", category: "weapon", grade: "metal", material: "metal",
    star: 1, stats: { power: 10, ep: 8 }, price: 28, sellPrice: 11,
    icon: "./equipment/icons/weapon-trident.png", palette: ["#cdd2d8", "#828a94", "#4b3826"],
  },
};

export const ITEMS: Record<string, ItemDef> = {
  ...buildClothItems(),
  ...WEAPON_ITEMS,
};

export function isBow(weaponId?: string): boolean {
  return Boolean(weaponId && ITEMS[weaponId]?.twoHanded && weaponId.startsWith("weapon-bow"));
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
  if (!weaponId || !ITEMS[weaponId]) return null;
  if (weaponId.startsWith("weapon-club") || weaponId.startsWith("weapon-hammer") || weaponId.startsWith("weapon-mace")) {
    return { name: "Crushing Blow", epCost: 60, cooldown: 6, kind: "slam", damageMult: 2.1, range: 36, aoeRadius: 48, icon: "./hud/ab-slam.png", description: "AoE slam hitting nearby enemies" };
  }
  if (weaponId.startsWith("weapon-shank")) {
    return { name: "Flurry Stab", epCost: 42, cooldown: 4, kind: "flurry", damageMult: 2.4, range: 30, icon: "./hud/ab-flurry.png", description: "Rapid burst + 3s haste" };
  }
  if (weaponId.startsWith("weapon-bow")) {
    return { name: "Piercing Shot", epCost: 48, cooldown: 4.5, kind: "volley", damageMult: 2.2, range: 155, icon: "./hud/ab-volley.png", description: "Piercing arrow hits every foe in a line · uses 1 arrow" };
  }
  return { name: "Whirlwind Cleave", epCost: 54, cooldown: 5, kind: "cleave", damageMult: 2.0, range: 36, aoeRadius: 46, icon: "./hud/ab-cleave.png", description: "Sweeping cleave around the Bot" };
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
  "chest-prismatic": 0, "chest-red": 1, "chest-wooden": 2,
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
    if (loot.powerBoostSec || loot.speedBoostSec || loot.healHp || loot.restoreEp) return [5, 3, -loot.sellPrice, loot.name];
    return [7, 0, -loot.sellPrice, loot.name];
  }
  if (CHESTS[id]) return [2, CHEST_SORT_RANK[id] ?? 3, 0, CHESTS[id].name];
  const item = ITEMS[id];
  if (item) {
    if (item.category === "weapon") return [3, -10 - item.star, -item.price, item.name];
    return [4, ARMOR_SLOT_ORDER[item.slot] ?? 9, -item.star, item.name];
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

const CLOTH_KEYS = ["head", "shoulders", "chest", "hands", "pants", "boots"] as const;
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clothId = (star: 0 | 1 | 2 | 3) => `cloth-${pick(CLOTH_KEYS)}-${star}`;
const WEAPON_IDS = Object.keys(WEAPON_ITEMS);

export function openChest(chestId: string, ctx?: DiscoveryCtx): { items: string[]; gold: number } {
  const chest = CHESTS[chestId];
  if (!chest) return { items: [], gold: 0 };
  const luckMult = Math.max(1, ctx?.luckMult ?? 1);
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

export function rollDestroyedScrapId(itemId: string): string {
  const mat = ITEMS[itemId]?.material ?? "cloth";
  if (mat === "metal") return "loot-metal-scraps";
  if (mat === "rusty-metal") return "loot-rusty-scraps";
  if (mat === "leather") return "loot-leather-scraps";
  if (mat === "wood") return "loot-wood-scraps";
  return pick(CLOTH_SCRAP_IDS);
}

const BANDIT_WEAPONS_LOW = ["weapon-club-0", "weapon-shank-0", "weapon-bow-0", "weapon-hammer-0", "weapon-axe-0"] as const;
const BANDIT_WEAPONS_HIGH = ["weapon-club-1", "weapon-shank-1", "weapon-mace-0", "weapon-axe-0", "weapon-sword-0", "weapon-spear-0"] as const;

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
  for (const spec of pool) equipped[spec.slot] = `cloth-${spec.key}-${rollStar()}`;
  if (Math.random() < 0.78 + s * 0.22) {
    const useHigh = s >= 0.45 && Math.random() < (s - 0.25) * 0.9;
    equipped.weapon1 = useHigh ? pick(BANDIT_WEAPONS_HIGH) : pick(BANDIT_WEAPONS_LOW);
  }
  return equipped;
}

export function getSellPrice(id: string): number {
  return ITEMS[id]?.sellPrice ?? CHESTS[id]?.sellPrice ?? LOOT[id]?.sellPrice ?? 1;
}

export function getItemPrice(id: string): number {
  return ITEMS[id]?.price ?? CHESTS[id]?.price ?? LOOT[id]?.price ?? 10;
}

export function rollShopStock(tab: ShopCategory, count = 6, ctx?: DiscoveryCtx): string[] {
  if (tab === "misc") {
    const pool = [
      "loot-firewood", "loot-firewood", "loot-dry-grass", "loot-cow-milk",
      "loot-pork-cooked-2", "loot-wolf-cooked-2", "loot-slime-gel", "loot-feather",
      "ammo-arrow-0", "chest-wooden", "chest-wooden", "chest-red", "chest-prismatic",
    ];
    const items = Array.from({ length: count }, () => pick(pool));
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
    if (item.category === tab) byStar[item.star].push(item);
  }
  const activeStars = ([0, 1, 2, 3] as const).filter(s => byStar[s].length > 0);
  if (activeStars.length === 0) return [];
  const totalWeight = activeStars.reduce<number>((sum, s) => sum + starWeights[s], 0);
  const pickWeightedItem = (): string => {
    let roll = Math.random() * totalWeight;
    for (const s of activeStars) {
      roll -= starWeights[s];
      if (roll <= 0) return pick(byStar[s]).id;
    }
    return pick(byStar[activeStars[activeStars.length - 1]]).id;
  };
  return Array.from({ length: count }, pickWeightedItem);
}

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
  bagUids: number[];
  equippedSlots: EquipSlot[];
}

const EQUIP_COMBINE_ORDER: readonly EquipSlot[] = [
  "weapon1", "weapon2", "head", "shoulders", "chest", "gloves", "pants", "boots", "back", "wings",
];

export function findCombinableGroups(bag: Bag, equipped: EquippedMap = {}): CombinableGroup[] {
  const byId = new Map<string, { bagUids: number[]; equippedSlots: EquipSlot[] }>();
  const ensure = (id: string) => {
    let entry = byId.get(id);
    if (!entry) {
      entry = { bagUids: [], equippedSlots: [] };
      byId.set(id, entry);
    }
    return entry;
  };
  for (const slot of EQUIP_COMBINE_ORDER) {
    const id = equipped[slot];
    if (id && ITEMS[id]?.nextId) ensure(id).equippedSlots.push(slot);
  }
  for (const slot of bag.slots) {
    if (ITEMS[slot.id]?.nextId) ensure(slot.id).bagUids.push(slot.uid);
  }
  const groups: CombinableGroup[] = [];
  for (const [itemId, entry] of byId) {
    const total = entry.equippedSlots.length + entry.bagUids.length;
    if (total < 3) continue;
    const eqTake = Math.min(2, entry.equippedSlots.length);
    const bagTake = 3 - eqTake;
    if (entry.bagUids.length >= bagTake) {
      groups.push({ itemId, equippedSlots: entry.equippedSlots.slice(0, eqTake), bagUids: entry.bagUids.slice(0, bagTake) });
    }
  }
  return groups;
}

export function combineThree(
  bag: Bag,
  itemId: string,
  equipped: EquippedMap = {}
): { created: string; autoEquipped: boolean; equippedSlot?: EquipSlot; createdUid?: number } | null {
  const next = ITEMS[itemId]?.nextId;
  if (!next) return null;

  const equippedSlots: EquipSlot[] = [];
  for (const slot of EQUIP_COMBINE_ORDER) {
    if (equipped[slot] === itemId && equippedSlots.length < 2) equippedSlots.push(slot);
  }
  const needFromBag = 3 - equippedSlots.length;
  const bagMatches: number[] = [];
  for (let i = 0; i < bag.slots.length && bagMatches.length < needFromBag; i++) {
    if (bag.slots[i].id === itemId) bagMatches.push(bag.slots[i].uid);
  }
  if (bagMatches.length < needFromBag) return null;

  if (equippedSlots.length > 0) {
    for (const uid of bagMatches) bag.removeByUid(uid, 1);
    const primarySlot = equippedSlots[0];
    equipped[primarySlot] = next;
    for (let i = 1; i < equippedSlots.length; i++) delete equipped[equippedSlots[i]];
    if (ITEMS[next]?.twoHanded && equipped.weapon2 && primarySlot === "weapon1") {
      bag.add(equipped.weapon2, 1);
      delete equipped.weapon2;
    }
    return { created: next, autoEquipped: true, equippedSlot: primarySlot };
  }

  const createdUid = bag.replaceByUid(bagMatches[0], next) ?? undefined;
  bag.removeByUid(bagMatches[1], 1);
  bag.removeByUid(bagMatches[2], 1);
  return { created: next, autoEquipped: false, createdUid };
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

  ctx.fillStyle = dark;
  for (let i = 0; i < 20; i++) ctx.fillRect(6 + i, 24 - i, 4, 4);
  ctx.fillStyle = mid;
  for (let i = 0; i < 18; i++) ctx.fillRect(7 + i, 24 - i, 2, 2);
  ctx.fillStyle = light;
  for (let i = 6; i < 18; i++) ctx.fillRect(7 + i, 23 - i, 2, 2);
}
