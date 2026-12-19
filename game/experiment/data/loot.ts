import type { Bag } from "../bag";

export type ContainerKind = "chest" | "pack";

export interface ChestDef {
  id: string;
  name: string;
  kind: ContainerKind;
  star: 0 | 1 | 2 | 3;
  tier: "wooden" | "iron" | "red" | "prismatic" | "pack-0" | "pack-1" | "pack-2" | "pack-3";
  price: number;
  sellPrice: number;
  frames: string[];
}

const SPIN_DIRS = [
  "south", "south-west", "west", "north-west", "north", "north-east", "east", "south-east",
] as const;

const chestFrames = (uuid: string): string[] =>
  SPIN_DIRS.map(d => `./meadow/woodland/${uuid}-${d}.png`);

const WOODEN_CHEST_UUID = "e4b348b6-32e7-48cc-b773-e4761dda06b6";

export const CHESTS: Record<string, ChestDef> = {
  "chest-wooden": {
    id: "chest-wooden",
    name: "Wooden Chest",
    kind: "chest",
    star: 0,
    tier: "wooden",
    price: 8,
    sellPrice: 3,
    frames: chestFrames(WOODEN_CHEST_UUID),
  },
  "chest-iron": {
    id: "chest-iron",
    name: "Ironbound Chest",
    kind: "chest",
    star: 1,
    tier: "iron",
    price: 13,
    sellPrice: 5,
    frames: chestFrames(WOODEN_CHEST_UUID),
  },
  "chest-red": {
    id: "chest-red",
    name: "Red & Gold Chest",
    kind: "chest",
    star: 2,
    tier: "red",
    price: 18,
    sellPrice: 7,
    frames: chestFrames("42b0b671-4d02-437a-b2a2-768efad1376e"),
  },
  "chest-prismatic": {
    id: "chest-prismatic",
    name: "Prismatic Chest",
    kind: "chest",
    star: 3,
    tier: "prismatic",
    price: 36,
    sellPrice: 14,
    frames: chestFrames("df87103e-c960-469d-8979-6d941a690476"),
  },
  "pack-0": {
    id: "pack-0",
    name: "Forager Loot Bag",
    kind: "pack",
    star: 0,
    tier: "pack-0",
    price: 6,
    sellPrice: 2,
    frames: ["./hud/bag-pouch.png"],
  },
  "pack-1": {
    id: "pack-1",
    name: "Hunter Loot Bag",
    kind: "pack",
    star: 1,
    tier: "pack-1",
    price: 12,
    sellPrice: 5,
    frames: ["./hud/bag-pouch.png"],
  },
  "pack-2": {
    id: "pack-2",
    name: "Prime Loot Bag",
    kind: "pack",
    star: 2,
    tier: "pack-2",
    price: 22,
    sellPrice: 9,
    frames: ["./hud/bag-pouch.png"],
  },
  "pack-3": {
    id: "pack-3",
    name: "Alpha Loot Bag",
    kind: "pack",
    star: 3,
    tier: "pack-3",
    price: 38,
    sellPrice: 15,
    frames: ["./hud/bag-pouch.png"],
  },
};

export function isChest(id: string): boolean {
  return id in CHESTS;
}

export function isMaterialPack(id: string): boolean {
  return CHESTS[id]?.kind === "pack";
}

let containerSpritesPromise: Promise<void> | null = null;

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function recolorIronChestFrame(img: HTMLImageElement): string {
  const w = img.naturalWidth || 32;
  const h = img.naturalHeight || 32;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const warm = (r - b) / 255;
    if (lum < 0.14) {
      d[i] = Math.round(r * 0.72);
      d[i + 1] = Math.round(g * 0.76);
      d[i + 2] = Math.round(Math.min(255, b * 0.88 + 8));
    } else if (warm > 0.14) {
      // Dark weathered ash-oak planks
      d[i] = Math.min(255, Math.round(lum * 134 + 14));
      d[i + 1] = Math.min(255, Math.round(lum * 120 + 14));
      d[i + 2] = Math.min(255, Math.round(lum * 112 + 18));
    } else {
      // Forged cold steel-iron bands, clasps & rivets
      d[i] = Math.min(255, Math.round(lum * 250 + 38));
      d[i + 1] = Math.min(255, Math.round(lum * 262 + 44));
      d[i + 2] = Math.min(255, Math.round(lum * 282 + 56));
    }
  }
  ctx.putImageData(id, 0, 0);
  return c.toDataURL("image/png");
}

function recolorPackIcon(
  img: HTMLImageElement,
  shadow: readonly [number, number, number],
  mid: readonly [number, number, number],
  hi: readonly [number, number, number],
  seal: readonly [number, number, number]
): string {
  const w = img.naturalWidth || 32;
  const h = img.naturalHeight || 32;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.15) continue;
    if (lum < 0.52) {
      const t = Math.max(0, Math.min(1, (lum - 0.15) / 0.37));
      d[i] = lerp(shadow[0], mid[0], t);
      d[i + 1] = lerp(shadow[1], mid[1], t);
      d[i + 2] = lerp(shadow[2], mid[2], t);
    } else {
      const t = Math.max(0, Math.min(1, (lum - 0.52) / 0.44));
      d[i] = lerp(mid[0], hi[0], t);
      d[i + 1] = lerp(mid[1], hi[1], t);
      d[i + 2] = lerp(mid[2], hi[2], t);
    }
  }
  ctx.putImageData(id, 0, 0);
  // Crisp 3x3 pixel clasp/wax-seal tag at center-front tie so packs read distinctly from the HUD Bag icon.
  const cx = Math.floor(w / 2) - 1;
  const cy = Math.floor(h * 0.44);
  ctx.fillStyle = "#1a1410";
  ctx.fillRect(cx - 1, cy - 1, 5, 5);
  ctx.fillStyle = `rgb(${seal[0]},${seal[1]},${seal[2]})`;
  ctx.fillRect(cx, cy, 3, 3);
  ctx.fillStyle = "#fff8dc";
  ctx.fillRect(cx, cy, 1, 1);
  return c.toDataURL("image/png");
}

/** Generate pixel-crisp palette variants for `1★` Ironbound Chest and `0★–3★` Material Packs once before GPU upload. */
export function initContainerSprites(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (containerSpritesPromise) return containerSpritesPromise;
  containerSpritesPromise = (async () => {
    const baseChestUrls = chestFrames(WOODEN_CHEST_UUID);
    const [pouchImg, ...woodenImgs] = await Promise.all([
      loadHtmlImage("./hud/bag-pouch.png"),
      ...baseChestUrls.map(loadHtmlImage),
    ]);
    if (woodenImgs.every((im): im is HTMLImageElement => Boolean(im))) {
      CHESTS["chest-iron"].frames = woodenImgs.map(recolorIronChestFrame);
    }
    if (pouchImg) {
      CHESTS["pack-0"].frames = [
        recolorPackIcon(pouchImg, [76, 58, 38], [166, 136, 94], [232, 210, 166], [178, 152, 112]),
      ];
      CHESTS["pack-1"].frames = [
        recolorPackIcon(pouchImg, [38, 52, 58], [92, 120, 130], [182, 210, 220], [198, 214, 228]),
      ];
      CHESTS["pack-2"].frames = [
        recolorPackIcon(pouchImg, [78, 20, 24], [166, 46, 50], [242, 182, 86], [248, 202, 76]),
      ];
      CHESTS["pack-3"].frames = [
        recolorPackIcon(pouchImg, [50, 24, 84], [122, 60, 182], [246, 212, 114], [138, 242, 255]),
      ];
    }
  })();
  return containerSpritesPromise;
}

export type HudArtifactKey = "goldShots" | "goldenPotion" | "rescueStrike";

export const ARTIFACT_ORDER: readonly { id: string; key: HudArtifactKey }[] = [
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
  /** Characteristic cooking gauge sweet-spot center `[0..1]` (lighter foods left ~0.27, heavier cuts right ~0.74). */
  cookTargetCenter?: number;
  /** Relative sizzle cursor speed multiplier for this raw ingredient (`1.0` default). */
  cookSpeedMult?: number;
  cookedTiers?: readonly [string, string, string, string];
  healHp?: number;
  restoreEp?: number;
  /** Rapid post-meal HP regeneration rate (HP/s) granted for 3s after finishing eating. */
  foodRegenHpPerSec?: number;
  /** Rapid post-meal EP regeneration rate (EP/s) granted for 3s after finishing eating. */
  foodRegenEpPerSec?: number;
  /** Channel duration in seconds required to eat this meal at Camp (default 3s). */
  eatDurationSec?: number;
  /** True on 3★ Master Meals: grants the 10-minute Well Fed buff (+10% MaxHP, +1.8 HP/s, +1.2 EP/s). */
  grantsWellFed?: boolean;
  speedBoostSec?: number;
  powerBoostSec?: number;
  isFuel?: boolean;
  isKindling?: boolean;
  isLantern?: boolean;
  isLanternFuel?: boolean;
  isGoldShot?: boolean;
  /** Number of units bought per Trader purchase for stackable packs (defaults to 1). */
  shopBuyQty?: number;
  unlockAbility?: HudArtifactKey;
  grantGrace?: number;
  tutorialTitle?: string;
  tutorialBody?: string;
  tutorialHint?: string;
  /** Arrow ammo star tier (stackable; consumed by bows, highest bonus damage first). */
  arrowStar?: 0 | 1 | 2 | 3;
  /** Exact flat damage bonus added per bow shot (Masterwork arrows grant extra flat damage at the same star). */
  arrowBonusDmg?: number;
  /** Same-star Masterwork quality crafted via an All-Perfect workbench round (highlighted name + bonus damage). */
  isMasterwork?: boolean;
  /** Crafting material (feathers, stone, bronze, etc.), sorted with other materials. */
  isCraftMat?: boolean;
  /** Rare enchanting catalyst (Chaos Gem, Slice 7). */
  isEnchantMat?: boolean;
  description: string;
}

const ARROW_NAMES = [
  "Wood-Tipped Arrow",
  "Stone-Tipped Arrow",
  "Metal-Tipped Arrow",
  "Bronze-Tipped Arrow",
] as const;
/** Flat damage each standard arrow adds to a bow hit, by arrow star (0★..3★). */
export const ARROW_DMG_BONUS = [2, 4, 7, 10] as const;
/** Flat damage each same-star Masterwork arrow adds to a bow hit, by arrow star (0★..3★). */
export const MASTERWORK_ARROW_DMG_BONUS = [4, 6, 9, 13] as const;

export const CLOTH_RAG_IDS = ["loot-scraps", "loot-scraps-2", "loot-scraps-3"] as const;

/** All arrow ids ordered by highest flat damage first (then highest star) for automatic bow loading. */
export const ARROW_IDS_BEST_FIRST = [
  "ammo-arrow-mw-3",
  "ammo-arrow-3",
  "ammo-arrow-mw-2",
  "ammo-arrow-2",
  "ammo-arrow-mw-1",
  "ammo-arrow-mw-0",
  "ammo-arrow-1",
  "ammo-arrow-0",
] as const;

function buildArrowLoot(): Record<string, LootDef> {
  const map: Record<string, LootDef> = {};
  for (const star of [0, 1, 2, 3] as const) {
    const id = `ammo-arrow-${star}`;
    const bonus = ARROW_DMG_BONUS[star];
    map[id] = {
      id,
      name: ARROW_NAMES[star],
      icon: `./equipment/icons/ammo-arrow-${star}.png`,
      price: [2, 3, 5, 8][star],
      sellPrice: [1, 1, 2, 3][star],
      star,
      arrowStar: star,
      arrowBonusDmg: bonus,
      description: `Bow ammo · +${bonus} bow damage · Craft at Camp`,
    };
    const mwId = `ammo-arrow-mw-${star}`;
    const mwBonus = MASTERWORK_ARROW_DMG_BONUS[star];
    map[mwId] = {
      id: mwId,
      name: `Masterwork ${ARROW_NAMES[star]}`,
      icon: `./equipment/icons/ammo-arrow-${star}.png`,
      price: [4, 6, 9, 14][star],
      sellPrice: [2, 2, 3, 5][star],
      star,
      arrowStar: star,
      arrowBonusDmg: mwBonus,
      isMasterwork: true,
      description: `Masterwork bow ammo · +${mwBonus} bow damage · All-Perfect Camp craft`,
    };
  }
  return map;
}

function formatFoodDesc(hpRate: number, epRate: number, star?: 0 | 1 | 2 | 3, cookHint?: string): string {
  const rates = epRate > 0 ? `+${hpRate} HP/s · +${epRate} EP/s` : `+${hpRate} HP/s`;
  const tier =
    star === 3 ? ` · 10m Well Fed (3★)` : star !== undefined ? ` (${star}★)` : "";
  const suffix = cookHint ? ` · ${cookHint}` : "";
  return `Eat 3s · ${rates} (3s)${tier}${suffix}`;
}

function buildCookedTiers(
  prefix: string,
  names: readonly string[],
  icons: readonly string[],
  hpRates: readonly [number, number, number, number],
  epRates: readonly [number, number, number, number],
  price: readonly number[],
  sell: readonly number[]
): Record<string, LootDef> {
  const map: Record<string, LootDef> = {};
  for (const star of [0, 1, 2, 3] as const) {
    const id = `${prefix}-${star}`;
    const hpRate = hpRates[star];
    const epRate = epRates[star];
    map[id] = {
      id,
      name: names[star],
      icon: icons[star],
      price: price[star],
      sellPrice: sell[star],
      star,
      isFood: true,
      eatDurationSec: 3,
      foodRegenHpPerSec: hpRate,
      foodRegenEpPerSec: epRate > 0 ? epRate : undefined,
      grantsWellFed: star === 3 ? true : undefined,
      healHp: Math.round(hpRate * 3),
      restoreEp: epRate > 0 ? Math.round(epRate * 3) : undefined,
      description: formatFoodDesc(hpRate, epRate, star),
    };
  }
  return map;
}

export const LOOT: Record<string, LootDef> = {
  "artifact-golden-potion": {
    id: "artifact-golden-potion",
    name: "Golden Flask",
    icon: "./hud/golden-potion.png",
    price: 75,
    sellPrice: 28,
    unlockAbility: "goldenPotion",
    tutorialTitle: "GOLDEN POTION UNLOCKED",
    tutorialBody: "Tap Golden Potion on your lower HUD for an emergency flat HP & EP heal at a flat gold cost.",
    tutorialHint: "Visit the Goblin Trader's FLASK tab to upgrade its restore amount or reduce its gold cost.",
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
    tutorialHint: "Castable anytime you hold Grace (no per-stretch limit) — all loot drops stay untouched!",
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
  "loot-stone": {
    id: "loot-stone",
    name: "Stone",
    icon: "./meadow/woodland/5a991ac6-0126-4756-9d51-8762d39047f1.png",
    price: 4,
    sellPrice: 1,
    isCraftMat: true,
    description: "Small roadside stones · 1★ Stone-Tipped Arrow material (Sell 1G)",
  },
  "loot-bronze": {
    id: "loot-bronze",
    name: "Bronze",
    icon: "./equipment/icons/loot-bronze.png",
    price: 16,
    sellPrice: 7,
    isCraftMat: true,
    description: "Rare warm bronze alloy · 3★ Bronze-Tipped Arrow material (Sell 7G)",
  },
  "loot-iron-ore": {
    id: "loot-iron-ore",
    name: "Raw Iron Ore",
    icon: "./equipment/icons/loot-iron-ore.png",
    price: 10,
    sellPrice: 4,
    isCraftMat: true,
    description: "Heavy iron-bearing ore chunks · Mined from roadside veins (Sell 4G)",
  },
  "loot-gold-ore": {
    id: "loot-gold-ore",
    name: "Raw Gold Ore",
    icon: "./equipment/icons/loot-gold-ore.png",
    price: 28,
    sellPrice: 12,
    isCraftMat: true,
    description: "Rare gold-veined quartz nuggets · Crush to Gold Dust at camp or smelt with Coal at Forge (Sell 12G)",
  },
  "loot-raw-hide": {
    id: "loot-raw-hide",
    name: "Raw Animal Hide",
    icon: "./equipment/icons/loot-raw-hide.png",
    price: 8,
    sellPrice: 3,
    isCraftMat: true,
    description: "Untanned beast pelt · Refine with Lard at camp into Cured Leather (Sell 3G)",
  },
  "loot-coal": {
    id: "loot-coal",
    name: "Coal",
    icon: "./equipment/icons/loot-coal.png",
    price: 4,
    sellPrice: 2,
    shopBuyQty: 3,
    isCraftMat: true,
    description: "Forge fuel · Mined from ore veins or charred from Firewood at a lit campfire (Sell 2G)",
  },
  "loot-aether-quartz": {
    id: "loot-aether-quartz",
    name: "Raw Aether Quartz",
    icon: "./equipment/icons/loot-aether-quartz.png",
    price: 22,
    sellPrice: 9,
    isCraftMat: true,
    description: "Glowing crystal shard from Shrines, Gold veins & Shrooms · Refine into Sacred Essence (Sell 9G)",
  },
  "loot-arrow-shafts": {
    id: "loot-arrow-shafts",
    name: "Arrow Shafts",
    icon: "./equipment/icons/loot-arrow-shafts.png",
    price: 3,
    sellPrice: 1,
    isCraftMat: true,
    description: "Whittled oak arrow shafts · Refined from Firewood for fletching Arrows & Quivers (Sell 1G)",
  },
  "loot-stone-tips": {
    id: "loot-stone-tips",
    name: "Knapped Stone Tips",
    icon: "./equipment/icons/loot-stone-tips.png",
    price: 3,
    sellPrice: 1,
    isCraftMat: true,
    description: "Chipped flint arrowheads · Refined from Stone for 1★ Stone-Tipped Arrows (Sell 1G)",
  },
  "loot-cloth-bolt": {
    id: "loot-cloth-bolt",
    name: "Cloth Bolt",
    icon: "./equipment/icons/loot-cloth-bolt.png",
    price: 12,
    sellPrice: 5,
    isCraftMat: true,
    description: "Woven wool-linen bolt · Refined from Cloth Rags for 0★ Cloth armor, Capes & Packs (Sell 5G)",
  },
  "loot-coarse-thread": {
    id: "loot-coarse-thread",
    name: "Coarse Thread",
    icon: "./equipment/icons/loot-coarse-thread.png",
    price: 6,
    sellPrice: 2,
    isCraftMat: true,
    description: "Spun flax-linen twine · Refined from Dry Grass or Cloth Rags for 0★ Cloth & Capes (Sell 2G)",
  },
  "loot-silk-cord": {
    id: "loot-silk-cord",
    name: "Spun Silk Cord",
    icon: "./equipment/icons/loot-silk-cord.png",
    price: 11,
    sellPrice: 4,
    isCraftMat: true,
    description: "Tough spun spider-silk cordage · Stitches 0★ Leather armor & Magical Quivers (Sell 4G)",
  },
  "loot-cured-leather": {
    id: "loot-cured-leather",
    name: "Cured Leather",
    icon: "./equipment/icons/loot-cured-leather.png",
    price: 15,
    sellPrice: 6,
    isCraftMat: true,
    description: "Oil-tanned leather hide · Refined from Raw Hide + Lard for 0★ Leather, Quivers & Packs (Sell 6G)",
  },
  "loot-leather-straps": {
    id: "loot-leather-straps",
    name: "Leather Straps",
    icon: "./equipment/icons/loot-leather-straps.png",
    price: 9,
    sellPrice: 4,
    isCraftMat: true,
    description: "Plain cut leather strips · Buckles 0★ Metal armor, Capes & Traveler Packs (Sell 4G)",
  },
  "loot-iron-ingot": {
    id: "loot-iron-ingot",
    name: "Iron Ingot",
    icon: "./equipment/icons/loot-iron-ingot.png",
    price: 22,
    sellPrice: 9,
    isCraftMat: true,
    description: "Smelted forged iron bar · Refined at a Forge with Coal for 0★ Metal armor (Sell 9G)",
  },
  "loot-gold-dust": {
    id: "loot-gold-dust",
    name: "Gold Dust",
    icon: "./equipment/icons/loot-gold-dust.png",
    price: 14,
    sellPrice: 6,
    isCraftMat: true,
    description: "Fine crushed gold powder · Refined from Raw Gold Ore to pack crushable Gold Shots (Sell 6G)",
  },
  "loot-sacred-essence": {
    id: "loot-sacred-essence",
    name: "Sacred Essence",
    icon: "./equipment/icons/loot-sacred-essence.png",
    price: 16,
    sellPrice: 7,
    isCraftMat: true,
    description: "Blessed arcane crystalline dust · Fuels Gold Shots & Magical Quiver crafting (Sell 7G)",
  },
  "loot-brittle-shells": {
    id: "loot-brittle-shells",
    name: "Brittle Pill Shells",
    icon: "./equipment/icons/loot-brittle-shells.png",
    price: 8,
    sellPrice: 3,
    isCraftMat: true,
    description: "Hollow hardened amber-gel casings · Refined from Slime Gel to hold Gold Shots (Sell 3G)",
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
    cookTargetCenter: 0.6,
    cookSpeedMult: 0.98,
    eatDurationSec: 3,
    foodRegenHpPerSec: 8,
    foodRegenEpPerSec: 2,
    healHp: 24,
    restoreEp: 6,
    cookedTiers: ["loot-wolf-cooked-0", "loot-wolf-cooked-1", "loot-wolf-cooked-2", "loot-wolf-cooked-3"],
    description: formatFoodDesc(8, 2, undefined, "Cook at Camp for 0★–3★ Steak"),
  },
  ...buildCookedTiers(
    "loot-wolf-cooked",
    ["Lukewarm Wolf Strip", "Charred Wolf Steak", "Savory Wolf Steak", "Golden Wolf Feast"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [12, 17, 26, 37],
    [4, 6, 9, 13],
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
    cookTargetCenter: 0.74,
    cookSpeedMult: 0.92,
    eatDurationSec: 3,
    foodRegenHpPerSec: 12,
    healHp: 36,
    cookedTiers: ["loot-pork-cooked-0", "loot-pork-cooked-1", "loot-pork-cooked-2", "loot-pork-cooked-3"],
    description: formatFoodDesc(12, 0, undefined, "Cook at Camp for 0★–3★ Roast"),
  },
  ...buildCookedTiers(
    "loot-pork-cooked",
    ["Lukewarm Pork Chop", "Charred Pork Chop", "Savory Pork Chop", "Golden Feast Chop"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [16, 22, 34, 48],
    [0, 0, 2, 4],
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
    isCraftMat: true,
    description: "Fine woven spider silk · Crafting material (Sell 10G)",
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
    cookTargetCenter: 0.41,
    cookSpeedMult: 1.04,
    eatDurationSec: 3,
    foodRegenHpPerSec: 7,
    foodRegenEpPerSec: 3,
    healHp: 21,
    restoreEp: 9,
    cookedTiers: ["loot-chicken-cooked-0", "loot-chicken-cooked-1", "loot-chicken-cooked-2", "loot-chicken-cooked-3"],
    description: formatFoodDesc(7, 3, undefined, "Cook at Camp for 0★–3★ Roast Chicken"),
  },
  ...buildCookedTiers(
    "loot-chicken-cooked",
    ["Lukewarm Chicken", "Charred Chicken", "Savory Roast Chicken", "Golden Roast Chicken"],
    ["./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-1.png", "./equipment/icons/food-roast-2.png", "./equipment/icons/food-roast-3.png"],
    [10, 14, 22, 31],
    [5, 8, 12, 17],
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
    cookTargetCenter: 0.27,
    cookSpeedMult: 1.12,
    eatDurationSec: 3,
    foodRegenHpPerSec: 3,
    foodRegenEpPerSec: 4,
    healHp: 9,
    restoreEp: 12,
    cookedTiers: ["loot-scrambled-0", "loot-scrambled-1", "loot-scrambled-2", "loot-scrambled-3"],
    description: formatFoodDesc(3, 4, undefined, "Cook at Camp for 0★–3★ Scrambled Eggs"),
  },
  ...buildCookedTiers(
    "loot-scrambled",
    ["Runny Scrambled Eggs", "Scrambled Eggs", "Fluffy Scrambled Eggs", "Golden Scrambled Eggs"],
    ["./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png", "./equipment/icons/food-scrambled.png"],
    [5, 7, 11, 16],
    [8, 12, 18, 26],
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
  "loot-gold-shot": {
    id: "loot-gold-shot",
    name: "Gold Shot",
    icon: "./hud/gold-shot.png",
    price: 4,
    sellPrice: 2,
    shopBuyQty: 5,
    isGoldShot: true,
    tutorialTitle: "GOLD SHOTS",
    tutorialBody:
      "Consumable golden charges that empower your attacks for 2× damage (spends 1 Gold Shot per hit). Toggle Gold Shots ON/OFF on your lower HUD anytime.",
    tutorialHint: "Buy stacks of 5 from the Goblin Trader (MISC) or loot them from Bandits, Bears & Chests.",
    description: "Consumable · 2× attack damage (1 charge per hit) · Buy stacks of 5 at Trader",
  },
  "loot-lantern": {
    id: "loot-lantern",
    name: "Improvised Lantern",
    icon: "./equipment/icons/loot-lantern.png",
    price: 60,
    sellPrice: 26,
    isLantern: true,
    tutorialTitle: "IMPROVISED LANTERN",
    tutorialBody:
      "Automatically lights itself mid-evening using 1 Kindling (Wood Scraps or Cloth) and passively burns Lard to illuminate the dark around your Bot.",
    tutorialHint: "Pauses Lard burn while resting by a lit campfire · Upgrade Radius & Fuel Efficiency at the Goblin Trader.",
    description: "Auto-lights mid-evening (1 Kindling) · Burns Lard for a warm night light sphere · Upgrade at Trader",
  },
  "loot-lard": {
    id: "loot-lard",
    name: "Lard",
    icon: "./equipment/icons/loot-lard.png",
    price: 6,
    sellPrice: 3,
    isLanternFuel: true,
    description: "Rendered animal fat · Passive fuel for Improvised Lantern at night (Sell 3G)",
  },
  "loot-chaos-gem": {
    id: "loot-chaos-gem",
    name: "Chaos Gem",
    icon: "./equipment/icons/loot-chaos-gem.png",
    price: 75,
    sellPrice: 24,
    isEnchantMat: true,
    description: "Tap to imbue any Weapon or Armor (+1..+3) · Failure resets enchants to +0 (never destroys gear)",
  },
};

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

/** Roll a random 0★–3★ chest tier (tougher enemies have better odds). */
export function rollChestId(danger = 0): string {
  const r = Math.random();
  const prismatic = 0.05 + danger * 0.06;
  const red = 0.16 + danger * 0.13;
  const iron = 0.28 + danger * 0.12;
  if (r < prismatic) return "chest-prismatic";
  if (r < prismatic + red) return "chest-red";
  if (r < prismatic + red + iron) return "chest-iron";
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

  const hasLantern = ctx.bag.has("loot-lantern") || Boolean(ctx.groundIds?.includes("loot-lantern"));
  if (!hasLantern) {
    const lanternChance =
      (tier === "boss" ? 0.08 : tier === "bandit" ? 0.032 : tier === "mid" ? 0.009 : 0.003) * luckMult;
    if (Math.random() < lanternChance) return "loot-lantern";
  }

  const goldShotChance =
    (tier === "boss" ? 0.24 : tier === "bandit" ? 0.14 : tier === "mid" ? 0.045 : 0.015) * luckMult;
  if (Math.random() < Math.min(0.65, goldShotChance)) return "loot-gold-shot";
  return null;
}
