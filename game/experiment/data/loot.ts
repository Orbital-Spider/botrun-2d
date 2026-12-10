import type { Bag } from "../bag";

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
  bag: Bag;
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
/** Flat damage each arrow adds to a bow hit, by arrow star (better arrows hit harder). */
export const ARROW_DMG_BONUS = [2, 4, 7, 10] as const;

/** All arrow ids, best star first. */
export const ARROW_IDS_BEST_FIRST = ["ammo-arrow-3", "ammo-arrow-2", "ammo-arrow-1", "ammo-arrow-0"] as const;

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
      description: `Bow ammo · +${ARROW_DMG_BONUS[star]} bow damage · Craft at Camp`,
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
  ...buildCookedTiers(
    "loot-wolf-cooked",
    ["Lukewarm Wolf Strip", "Charred Wolf Steak", "Savory Wolf Steak", "Golden Wolf Feast"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [42, 55, 85, 120],
    [13, 15, 22, 34],
    [5, 6, 10, 16]
  ),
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
  ...buildCookedTiers(
    "loot-pork-cooked",
    ["Lukewarm Pork Chop", "Charred Pork Chop", "Savory Pork Chop", "Golden Feast Chop"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [48, 65, 100, 145],
    [14, 16, 25, 38],
    [6, 7, 11, 18]
  ),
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
  ...buildCookedTiers(
    "loot-chicken-cooked",
    ["Lukewarm Chicken", "Charred Chicken", "Savory Roast Chicken", "Golden Roast Chicken"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [38, 52, 80, 112],
    [12, 14, 21, 32],
    [5, 6, 9, 15]
  ),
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
  ...buildCookedTiers(
    "loot-scrambled",
    ["Runny Scrambled Eggs", "Scrambled Eggs", "Fluffy Scrambled Eggs", "Golden Scrambled Eggs"],
    ["./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png"],
    [20, 28, 42, 60],
    [7, 8, 12, 18],
    [3, 3, 5, 8]
  ),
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

// Preserve exact +10 EP on 3★ Wolf & Pork master roasts
LOOT["loot-wolf-cooked-3"].restoreEp = 10;
LOOT["loot-wolf-cooked-3"].description = "+120 HP · +10 EP (3★ Master Roast)";
LOOT["loot-pork-cooked-3"].restoreEp = 10;
LOOT["loot-pork-cooked-3"].description = "+145 HP · +10 EP (3★ Master Roast)";

export function isLoot(id: string): boolean {
  return id in LOOT;
}

export function isArrow(id: string): boolean {
  return LOOT[id]?.arrowStar !== undefined;
}

export function isCampFuel(id: string): boolean {
  return Boolean(LOOT[id]?.isFuel);
}

export function isCampKindling(id: string): boolean {
  return Boolean(LOOT[id]?.isKindling);
}

export type EnemyDropTier = "weak" | "mid" | "bandit" | "boss";

const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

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
    a => !ctx.unlocked[a.key] && !ctx.bag.has(a.id) && !(ctx.groundIds?.includes(a.id))
  );
  if (missing.length === 0) return null;
  if (Math.random() < 0.7) return missing[0].id;
  return pick(missing).id;
}

/** Roll a rare artifact or Grace Feather discovery drop from a defeated enemy. */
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
