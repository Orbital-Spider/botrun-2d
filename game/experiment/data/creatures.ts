import type { SfxName } from "../audio";
import type { EnemyDropTier } from "./loot";

export const HUMAN_ATLAS_URL = new URL("../../human-combat.png", import.meta.url).href;

export type Action = "idle" | "move" | "attack1" | "attack2" | "death";
export type ClipDef = { column: number; count: number; fps: number };

export type MobKind =
  | "human"
  | "slime"
  | "wolf"
  | "bear"
  | "cow"
  | "pig"
  | "boar"
  | "spider"
  | "shroom"
  | "goblin_trader"
  | "trader_mule"
  | "chicken"
  | "barn_rooster"
  | "speckled_hen"
  | "brood_sow"
  | "feral_mudback"
  | "pasture_bull"
  | "highland_cow"
  | "bog_slime"
  | "amber_ooze"
  | "ironback_boar"
  | "warboar_tusker"
  | "blightcap_shroom"
  | "lantern_shroom"
  | "nightfang_widow"
  | "boneback_spider"
  | "blackfang_wolf"
  | "ash_warhound"
  | "silverback_grizzly"
  | "scarred_war_bear"
  | "skeleton";

export const SHARED_MOB_KINDS = [
  "slime",
  "wolf",
  "bear",
  "cow",
  "pig",
  "boar",
  "spider",
  "shroom",
  "goblin_trader",
  "trader_mule",
  "chicken",
  "barn_rooster",
  "speckled_hen",
  "brood_sow",
  "feral_mudback",
  "pasture_bull",
  "highland_cow",
  "bog_slime",
  "amber_ooze",
  "ironback_boar",
  "warboar_tusker",
  "blightcap_shroom",
  "lantern_shroom",
  "nightfang_widow",
  "boneback_spider",
  "blackfang_wolf",
  "ash_warhound",
  "silverback_grizzly",
  "scarred_war_bear",
  "skeleton",
] as const;

const VARIANT_BASE_MAP: Partial<Record<MobKind, MobKind>> = {
  barn_rooster: "chicken",
  speckled_hen: "chicken",
  brood_sow: "pig",
  feral_mudback: "pig",
  pasture_bull: "cow",
  highland_cow: "cow",
  bog_slime: "slime",
  amber_ooze: "slime",
  ironback_boar: "boar",
  warboar_tusker: "boar",
  blightcap_shroom: "shroom",
  lantern_shroom: "shroom",
  nightfang_widow: "spider",
  boneback_spider: "spider",
  blackfang_wolf: "wolf",
  ash_warhound: "wolf",
  silverback_grizzly: "bear",
  scarred_war_bear: "bear",
};

/** Resolve any creature variant back to its base species family (e.g. `warboar_tusker` -> `boar`). */
export function baseSpecies(kind: MobKind): MobKind {
  return VARIANT_BASE_MAP[kind] ?? kind;
}

export interface MobSheetSpec {
  url: string;
  cols: number;
  cardSize: number;
  footY: number;
  deathLiftY?: number;
  atk2LiftY?: number;
  barY: number;
  clips: Record<Action, ClipDef>;
}

export interface CreatureDropSpec {
  id: string;
  /** Probability [0..1] before `DropRateMult`, or `"always"` with `minQty..maxQty`. */
  chance: number | "always";
  minQty?: number;
  maxQty?: number;
  offsetX?: number;
  offsetZ?: number;
}

export interface CreatureDef {
  kind: MobKind;
  name: string;
  friendly?: boolean;
  barColor: string;
  sheet: MobSheetSpec;
  stats: {
    hp: readonly [number, number];
    dmg: readonly [number, number];
    speed: readonly [number, number];
    aggro: number;
    xp: readonly [number, number];
  };
  combat: {
    attackCd: number;
    attack2Cd?: number;
    attackSfx: SfxName;
    attackSfxVol?: number;
    hurtSfx?: SfxName;
    hurtSfxVol?: number;
    splatter: "blood" | "slime" | "bone";
    deathVfx: "blood" | "slime" | "feathers" | "bone";
    deathSplatterCount: number;
    deathSfx?: SfxName;
  };
  loot: {
    discoveryTier: EnemyDropTier;
    /** Base gold before Luck's `RareFindMult` (0 for non-gold wildlife per Gold Drop Law). */
    baseGold?: (danger: number) => number;
    characteristic: readonly CreatureDropSpec[];
    woodChance: number;
    grassChance: number;
    bonusFeatherChance: number;
    chestBaseChance?: number;
  };
}

/** Early grassland/forest Bandit strength profile (hook for future zone bandit scaling). */
export const BANDIT_CONFIG = {
  meadowMin: 0.0,
  meadowMax: 0.62,
  forestMin: 0.22,
  forestMax: 1.0,
  extraPerStretch: 1,
  maxExtra: 6,
} as const;

/** Declarative single-source MMO creature registry: add a new species in one entry. */
export const CREATURES: Record<MobKind, CreatureDef> = {
  human: {
    kind: "human",
    name: "Bandit",
    barColor: "#ef6456",
    sheet: {
      url: HUMAN_ATLAS_URL,
      cols: 27,
      cardSize: 96,
      footY: 31 * Math.SQRT2,
      atk2LiftY: 0,
      barY: 70 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 6, fps: 8 },
        attack2: { column: 7, count: 6, fps: 8 },
        death: { column: 13, count: 7, fps: 8 },
      },
    },
    stats: { hp: [216, 465], dmg: [8, 20], speed: [44, 54], aggro: 108, xp: [18, 40] },
    combat: {
      attackCd: 0.85,
      attack2Cd: 0.96,
      attackSfx: "hit_unarmed",
      attackSfxVol: 0.78,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
      deathSfx: "human_death",
    },
    loot: {
      discoveryTier: "bandit",
      baseGold: danger => Math.round(5 + danger * 9),
      characteristic: [],
      woodChance: 0.34,
      grassChance: 0.18,
      bonusFeatherChance: 0.12,
    },
  },
  chicken: {
    kind: "chicken",
    name: "Chicken",
    barColor: "#d9c27a",
    sheet: {
      url: "./mobs/chicken.png",
      cols: 7,
      cardSize: 48,
      footY: 18 * Math.SQRT2,
      barY: 39 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 6 },
        move: { column: 1, count: 6, fps: 9 },
        attack1: { column: 0, count: 1, fps: 6 },
        attack2: { column: 0, count: 1, fps: 6 },
        death: { column: 0, count: 1, fps: 6 },
      },
    },
    stats: { hp: [54, 78], dmg: [1, 3], speed: [40, 46], aggro: 60, xp: [3, 5] },
    combat: {
      attackCd: 0.85,
      attackSfx: "beast_fowl_atk",
      attackSfxVol: 0.85,
      hurtSfx: "beast_fowl_hurt",
      hurtSfxVol: 0.8,
      splatter: "blood",
      deathVfx: "feathers",
      deathSplatterCount: 0,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-feather", chance: "always", minQty: 10, maxQty: 20 },
        { id: "loot-raw-chicken", chance: 0.45, offsetX: 10, offsetZ: 2 },
        { id: "loot-egg", chance: 0.3, offsetX: -4, offsetZ: 6 },
      ],
      woodChance: 0.16,
      grassChance: 0.18,
      bonusFeatherChance: 0,
    },
  },
  pig: {
    kind: "pig",
    name: "Farm Pig",
    barColor: "#d9c27a",
    sheet: {
      url: "./mobs/pig.png",
      cols: 23,
      cardSize: 64,
      footY: 14 * Math.SQRT2,
      barY: 36 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 11 },
        attack1: { column: 7, count: 8, fps: 11 },
        attack2: { column: 7, count: 8, fps: 11 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [126, 168], dmg: [4, 6], speed: [42, 48], aggro: 82, xp: [7, 10] },
    combat: {
      attackCd: 0.85,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.82,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.8,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-pork-chop", chance: 0.42, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.68, minQty: 1, maxQty: 2, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.55, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.16,
      grassChance: 0.32,
      bonusFeatherChance: 0.12,
    },
  },
  cow: {
    kind: "cow",
    name: "Meadow Cow",
    barColor: "#d9c27a",
    sheet: {
      url: "./mobs/cow.png",
      cols: 21,
      cardSize: 128,
      footY: 36 * Math.SQRT2,
      deathLiftY: 14 * Math.SQRT2,
      barY: 78 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 8 },
        attack1: { column: 7, count: 8, fps: 10 },
        attack2: { column: 7, count: 8, fps: 10 },
        death: { column: 15, count: 6, fps: 9 },
      },
    },
    stats: { hp: [198, 258], dmg: [5, 7], speed: [34, 40], aggro: 78, xp: [10, 13] },
    combat: {
      attackCd: 1.15,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.9,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.82,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-cow-milk", chance: 0.42, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.56, minQty: 1, maxQty: 2, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.72, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.16,
      grassChance: 0.32,
      bonusFeatherChance: 0.12,
    },
  },
  slime: {
    kind: "slime",
    name: "Forest Slime",
    barColor: "#9be25b",
    sheet: {
      url: "./mobs/slime.png",
      cols: 25,
      cardSize: 64,
      footY: 16 * Math.SQRT2,
      deathLiftY: 2 * Math.SQRT2,
      barY: 38 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 10 },
        attack1: { column: 9, count: 8, fps: 11 },
        attack2: { column: 9, count: 8, fps: 11 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [111, 147], dmg: [3, 4], speed: [32, 38], aggro: 90, xp: [13, 17] },
    combat: {
      attackCd: 1.15,
      attackSfx: "beast_slime_atk",
      attackSfxVol: 0.82,
      hurtSfx: "beast_slime_hurt",
      hurtSfxVol: 0.8,
      splatter: "slime",
      deathVfx: "slime",
      deathSplatterCount: 30,
      deathSfx: "slime_splat",
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [{ id: "loot-slime-gel", chance: 0.38, offsetX: 10, offsetZ: 2 }],
      woodChance: 0.16,
      grassChance: 0.32,
      bonusFeatherChance: 0.12,
    },
  },
  boar: {
    kind: "boar",
    name: "Wild Boar",
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/boar.png",
      cols: 23,
      cardSize: 72,
      footY: 18 * Math.SQRT2,
      barY: 41 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [216, 288], dmg: [9, 13], speed: [62, 70], aggro: 118, xp: [17, 22] },
    combat: {
      attackCd: 0.85,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.95,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.85,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-boar-tusk", chance: 0.38, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.52, minQty: 1, maxQty: 2, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.65, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.34,
      grassChance: 0.18,
      bonusFeatherChance: 0.12,
    },
  },
  shroom: {
    kind: "shroom",
    name: "Walking Toadstool",
    barColor: "#9be25b",
    sheet: {
      url: "./mobs/shroom.png",
      cols: 25,
      cardSize: 64,
      footY: 17 * Math.SQRT2,
      barY: 39 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 10 },
        attack1: { column: 9, count: 8, fps: 11 },
        attack2: { column: 9, count: 8, fps: 11 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [234, 312], dmg: [8, 12], speed: [38, 46], aggro: 96, xp: [18, 24] },
    combat: {
      attackCd: 0.85,
      attackSfx: "beast_slime_atk",
      attackSfxVol: 0.85,
      hurtSfx: "beast_slime_hurt",
      hurtSfxVol: 0.82,
      splatter: "slime",
      deathVfx: "slime",
      deathSplatterCount: 30,
      deathSfx: "slime_splat",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: () => 5,
      characteristic: [
        { id: "loot-shroom-cap", chance: 0.42, offsetX: 10, offsetZ: 2 },
        { id: "loot-aether-quartz", chance: 0.45, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.34,
      grassChance: 0.18,
      bonusFeatherChance: 0.12,
    },
  },
  spider: {
    kind: "spider",
    name: "Forest Spider",
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/spider.png",
      cols: 25,
      cardSize: 72,
      footY: 20 * Math.SQRT2,
      deathLiftY: 3 * Math.SQRT2,
      barY: 48 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 13 },
        attack1: { column: 9, count: 8, fps: 12 },
        attack2: { column: 9, count: 8, fps: 12 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [174, 234], dmg: [10, 14], speed: [66, 74], aggro: 122, xp: [18, 23] },
    combat: {
      attackCd: 0.76,
      attackSfx: "beast_spider_atk",
      attackSfxVol: 0.9,
      hurtSfx: "beast_spider_hurt",
      hurtSfxVol: 0.85,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [{ id: "loot-spider-silk", chance: 0.38, offsetX: 10, offsetZ: 2 }],
      woodChance: 0.16,
      grassChance: 0.18,
      bonusFeatherChance: 0.12,
    },
  },
  wolf: {
    kind: "wolf",
    name: "Wild Wolf",
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/wolf.png",
      cols: 23,
      cardSize: 96,
      footY: 31 * Math.SQRT2,
      barY: 69 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [186, 252], dmg: [10, 14], speed: [70, 78], aggro: 128, xp: [19, 25] },
    combat: {
      attackCd: 0.76,
      attackSfx: "beast_predator_atk",
      attackSfxVol: 0.92,
      hurtSfx: "beast_predator_hurt",
      hurtSfxVol: 0.85,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-wolf-meat", chance: 0.38, offsetX: 10, offsetZ: 2 },
        { id: "loot-raw-hide", chance: 0.68, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.16,
      grassChance: 0.18,
      bonusFeatherChance: 0.12,
    },
  },
  bear: {
    kind: "bear",
    name: "Brown Bear",
    barColor: "#ef6456",
    sheet: {
      url: "./mobs/bear.png",
      cols: 22,
      cardSize: 112,
      footY: 35 * Math.SQRT2,
      barY: 76 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 10 },
        attack1: { column: 7, count: 7, fps: 10 },
        attack2: { column: 7, count: 7, fps: 10 },
        death: { column: 14, count: 8, fps: 9 },
      },
    },
    stats: { hp: [1260, 1920], dmg: [32, 48], speed: [50, 58], aggro: 118, xp: [120, 165] },
    combat: {
      attackCd: 1.05,
      attackSfx: "beast_predator_atk",
      attackSfxVol: 1.0,
      hurtSfx: "beast_predator_hurt",
      hurtSfxVol: 0.9,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 36,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "boss",
      baseGold: danger => Math.round(14 + danger * 10),
      characteristic: [
        { id: "loot-bear-fur", chance: 0.55, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.72, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.34,
      grassChance: 0.18,
      bonusFeatherChance: 0,
      chestBaseChance: 0.45,
    },
  },
  goblin_trader: {
    kind: "goblin_trader",
    name: "Goblin Trader",
    friendly: true,
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/goblin-trader.png",
      cols: 7,
      cardSize: 48,
      footY: 24 * Math.SQRT2,
      barY: 46 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 6 },
        move: { column: 1, count: 6, fps: 9 },
        attack1: { column: 0, count: 1, fps: 6 },
        attack2: { column: 0, count: 1, fps: 6 },
        death: { column: 0, count: 1, fps: 6 },
      },
    },
    stats: { hp: [300, 300], dmg: [0, 0], speed: [36, 36], aggro: 0, xp: [0, 0] },
    combat: { attackCd: 1, attackSfx: "hit_unarmed", splatter: "blood", deathVfx: "blood", deathSplatterCount: 0 },
    loot: { discoveryTier: "weak", characteristic: [], woodChance: 0, grassChance: 0, bonusFeatherChance: 0 },
  },
  trader_mule: {
    kind: "trader_mule",
    name: "Trader Mule",
    friendly: true,
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/trader-mule.png",
      cols: 7,
      cardSize: 52,
      footY: 24 * Math.SQRT2,
      barY: 46 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 6 },
        move: { column: 1, count: 6, fps: 8 },
        attack1: { column: 0, count: 1, fps: 6 },
        attack2: { column: 0, count: 1, fps: 6 },
        death: { column: 0, count: 1, fps: 6 },
      },
    },
    stats: { hp: [300, 300], dmg: [0, 0], speed: [36, 36], aggro: 0, xp: [0, 0] },
    combat: { attackCd: 1, attackSfx: "hit_unarmed", splatter: "blood", deathVfx: "blood", deathSplatterCount: 0 },
    loot: { discoveryTier: "weak", characteristic: [], woodChance: 0, grassChance: 0, bonusFeatherChance: 0 },
  },
  barn_rooster: {
    kind: "barn_rooster",
    name: "Barn Rooster",
    barColor: "#e6a95c",
    sheet: {
      url: "./mobs/barn-rooster.png",
      cols: 13,
      cardSize: 56,
      footY: 14 * Math.SQRT2,
      barY: 38 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 6 },
        move: { column: 1, count: 6, fps: 10 },
        attack1: { column: 7, count: 6, fps: 10 },
        attack2: { column: 7, count: 6, fps: 10 },
        death: { column: 0, count: 1, fps: 6 },
      },
    },
    stats: { hp: [90, 126], dmg: [3, 5], speed: [48, 56], aggro: 92, xp: [6, 8] },
    combat: {
      attackCd: 0.72,
      attackSfx: "beast_fowl_atk",
      attackSfxVol: 0.9,
      hurtSfx: "beast_fowl_hurt",
      hurtSfxVol: 0.85,
      splatter: "blood",
      deathVfx: "feathers",
      deathSplatterCount: 0,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-feather", chance: "always", minQty: 14, maxQty: 24 },
        { id: "loot-raw-chicken", chance: 0.58, offsetX: 10, offsetZ: 2 },
        { id: "loot-egg", chance: 0.3, offsetX: -4, offsetZ: 6 },
      ],
      woodChance: 0.16,
      grassChance: 0.18,
      bonusFeatherChance: 0,
    },
  },
  speckled_hen: {
    kind: "speckled_hen",
    name: "Speckled Hen",
    barColor: "#d9c27a",
    sheet: {
      url: "./mobs/speckled-hen.png",
      cols: 7,
      cardSize: 48,
      footY: 15 * Math.SQRT2,
      barY: 37 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 6 },
        move: { column: 1, count: 6, fps: 9 },
        attack1: { column: 0, count: 1, fps: 6 },
        attack2: { column: 0, count: 1, fps: 6 },
        death: { column: 0, count: 1, fps: 6 },
      },
    },
    stats: { hp: [72, 102], dmg: [2, 3], speed: [42, 48], aggro: 60, xp: [5, 7] },
    combat: {
      attackCd: 0.85,
      attackSfx: "beast_fowl_atk",
      attackSfxVol: 0.85,
      hurtSfx: "beast_fowl_hurt",
      hurtSfxVol: 0.8,
      splatter: "blood",
      deathVfx: "feathers",
      deathSplatterCount: 0,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-feather", chance: "always", minQty: 12, maxQty: 22 },
        { id: "loot-egg", chance: "always", minQty: 2, maxQty: 3, offsetX: -4, offsetZ: 6 },
        { id: "loot-raw-chicken", chance: 0.5, offsetX: 10, offsetZ: 2 },
      ],
      woodChance: 0.16,
      grassChance: 0.18,
      bonusFeatherChance: 0,
    },
  },
  brood_sow: {
    kind: "brood_sow",
    name: "Brood Sow",
    barColor: "#e6a95c",
    sheet: {
      url: "./mobs/brood-sow.png",
      cols: 23,
      cardSize: 80,
      footY: 23 * Math.SQRT2,
      barY: 55 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 10 },
        attack1: { column: 7, count: 8, fps: 11 },
        attack2: { column: 7, count: 8, fps: 11 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [228, 294], dmg: [6, 9], speed: [38, 44], aggro: 92, xp: [12, 16] },
    combat: {
      attackCd: 0.92,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.9,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.85,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 30,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-pork-chop", chance: 0.72, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.92, minQty: 2, maxQty: 4, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.82, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.18,
      grassChance: 0.3,
      bonusFeatherChance: 0.1,
    },
  },
  feral_mudback: {
    kind: "feral_mudback",
    name: "Feral Mudback",
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/feral-mudback.png",
      cols: 23,
      cardSize: 80,
      footY: 15 * Math.SQRT2,
      barY: 39 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [204, 264], dmg: [8, 12], speed: [54, 62], aggro: 112, xp: [16, 21] },
    combat: {
      attackCd: 0.84,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.88,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.82,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-pork-chop", chance: 0.55, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.78, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.78, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.24,
      grassChance: 0.24,
      bonusFeatherChance: 0.1,
    },
  },
  pasture_bull: {
    kind: "pasture_bull",
    name: "Pasture Bull",
    barColor: "#f0a452",
    sheet: {
      url: "./mobs/pasture-bull.png",
      cols: 21,
      cardSize: 144,
      footY: 33 * Math.SQRT2,
      deathLiftY: 14 * Math.SQRT2,
      barY: 76 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 10 },
        attack1: { column: 7, count: 8, fps: 11 },
        attack2: { column: 7, count: 8, fps: 11 },
        death: { column: 15, count: 6, fps: 9 },
      },
    },
    stats: { hp: [324, 414], dmg: [10, 14], speed: [48, 56], aggro: 112, xp: [20, 26] },
    combat: {
      attackCd: 1.0,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.96,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.88,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 32,
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-cow-milk", chance: 0.45, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.82, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.92, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.18,
      grassChance: 0.3,
      bonusFeatherChance: 0.08,
    },
  },
  highland_cow: {
    kind: "highland_cow",
    name: "Highland Cow",
    barColor: "#d9c27a",
    sheet: {
      url: "./mobs/highland-cow.png",
      cols: 21,
      cardSize: 128,
      footY: 33 * Math.SQRT2,
      deathLiftY: 14 * Math.SQRT2,
      barY: 75 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 8 },
        attack1: { column: 7, count: 8, fps: 10 },
        attack2: { column: 7, count: 8, fps: 10 },
        death: { column: 15, count: 6, fps: 9 },
      },
    },
    stats: { hp: [276, 354], dmg: [7, 10], speed: [36, 42], aggro: 84, xp: [14, 19] },
    combat: {
      attackCd: 1.12,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.9,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.84,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
    },
    loot: {
      discoveryTier: "weak",
      characteristic: [
        { id: "loot-cow-milk", chance: 0.82, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.68, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.85, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.16,
      grassChance: 0.32,
      bonusFeatherChance: 0.1,
    },
  },
  bog_slime: {
    kind: "bog_slime",
    name: "Bog Slime",
    barColor: "#8ec96a",
    sheet: {
      url: "./mobs/bog-slime.png",
      cols: 25,
      cardSize: 48,
      footY: 13 * Math.SQRT2,
      deathLiftY: 2 * Math.SQRT2,
      barY: 27 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 10 },
        attack1: { column: 9, count: 8, fps: 11 },
        attack2: { column: 9, count: 8, fps: 11 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [162, 213], dmg: [4, 6], speed: [34, 40], aggro: 98, xp: [21, 28] },
    combat: {
      attackCd: 1.1,
      attackSfx: "beast_slime_atk",
      attackSfxVol: 0.85,
      hurtSfx: "beast_slime_hurt",
      hurtSfxVol: 0.82,
      splatter: "slime",
      deathVfx: "slime",
      deathSplatterCount: 32,
      deathSfx: "slime_splat",
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [{ id: "loot-slime-gel", chance: 0.58, offsetX: 10, offsetZ: 2 }],
      woodChance: 0.22,
      grassChance: 0.28,
      bonusFeatherChance: 0.1,
    },
  },
  amber_ooze: {
    kind: "amber_ooze",
    name: "Amber Ooze",
    barColor: "#f0b94b",
    sheet: {
      url: "./mobs/amber-ooze.png",
      cols: 25,
      cardSize: 48,
      footY: 13 * Math.SQRT2,
      deathLiftY: 2 * Math.SQRT2,
      barY: 25 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 10 },
        attack1: { column: 9, count: 8, fps: 11 },
        attack2: { column: 9, count: 8, fps: 11 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [153, 201], dmg: [5, 7], speed: [36, 42], aggro: 118, xp: [23, 30] },
    combat: {
      attackCd: 1.05,
      attackSfx: "beast_slime_atk",
      attackSfxVol: 0.85,
      hurtSfx: "beast_slime_hurt",
      hurtSfxVol: 0.82,
      splatter: "slime",
      deathVfx: "slime",
      deathSplatterCount: 32,
      deathSfx: "slime_splat",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: () => 6,
      characteristic: [
        { id: "loot-slime-gel", chance: 0.78, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-bronze", chance: 0.22, offsetX: -6, offsetZ: 4 },
        { id: "loot-aether-quartz", chance: 0.45, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.18,
      grassChance: 0.2,
      bonusFeatherChance: 0.08,
    },
  },
  ironback_boar: {
    kind: "ironback_boar",
    name: "Ironback Boar",
    barColor: "#e89448",
    sheet: {
      url: "./mobs/ironback-boar.png",
      cols: 23,
      cardSize: 80,
      footY: 22 * Math.SQRT2,
      barY: 51 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [354, 456], dmg: [13, 18], speed: [60, 68], aggro: 124, xp: [26, 34] },
    combat: {
      attackCd: 0.84,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 0.96,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.86,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 30,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-boar-tusk", chance: 0.52, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.72, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.84, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.3,
      grassChance: 0.16,
      bonusFeatherChance: 0.1,
    },
  },
  warboar_tusker: {
    kind: "warboar_tusker",
    name: "Warboar Tusker",
    barColor: "#ef6456",
    sheet: {
      url: "./mobs/warboar-tusker.png",
      cols: 23,
      cardSize: 96,
      footY: 25 * Math.SQRT2,
      barY: 58 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [426, 552], dmg: [16, 22], speed: [66, 74], aggro: 136, xp: [34, 44] },
    combat: {
      attackCd: 0.78,
      attackSfx: "beast_hoof_atk",
      attackSfxVol: 1.0,
      hurtSfx: "beast_hoof_hurt",
      hurtSfxVol: 0.9,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 34,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: () => 5,
      characteristic: [
        { id: "loot-boar-tusk", chance: 0.65, offsetX: 10, offsetZ: 2 },
        { id: "loot-metal-scraps", chance: 0.55, minQty: 1, maxQty: 2, offsetX: -4, offsetZ: 6 },
        { id: "loot-raw-hide", chance: 0.88, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: -6 },
        { id: "loot-lard", chance: 0.65, minQty: 2, maxQty: 3, offsetX: -8, offsetZ: 2 },
      ],
      woodChance: 0.24,
      grassChance: 0.12,
      bonusFeatherChance: 0.08,
      chestBaseChance: 0.2,
    },
  },
  blightcap_shroom: {
    kind: "blightcap_shroom",
    name: "Blightcap Shroom",
    barColor: "#b47be8",
    sheet: {
      url: "./mobs/blightcap-shroom.png",
      cols: 25,
      cardSize: 48,
      footY: 14 * Math.SQRT2,
      barY: 35 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 10 },
        attack1: { column: 9, count: 8, fps: 11 },
        attack2: { column: 9, count: 8, fps: 11 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [354, 468], dmg: [12, 17], speed: [40, 48], aggro: 108, xp: [26, 34] },
    combat: {
      attackCd: 0.84,
      attackSfx: "beast_slime_atk",
      attackSfxVol: 0.88,
      hurtSfx: "beast_slime_hurt",
      hurtSfxVol: 0.84,
      splatter: "slime",
      deathVfx: "slime",
      deathSplatterCount: 32,
      deathSfx: "slime_splat",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: () => 8,
      characteristic: [
        { id: "loot-shroom-cap", chance: 0.62, offsetX: 10, offsetZ: 2 },
        { id: "loot-aether-quartz", chance: 0.62, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.3,
      grassChance: 0.16,
      bonusFeatherChance: 0.1,
    },
  },
  lantern_shroom: {
    kind: "lantern_shroom",
    name: "Lantern Shroom",
    barColor: "#f5cf64",
    sheet: {
      url: "./mobs/lantern-shroom.png",
      cols: 25,
      cardSize: 48,
      footY: 13 * Math.SQRT2,
      barY: 33 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 10 },
        attack1: { column: 9, count: 8, fps: 11 },
        attack2: { column: 9, count: 8, fps: 11 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [312, 408], dmg: [10, 14], speed: [42, 50], aggro: 102, xp: [24, 32] },
    combat: {
      attackCd: 0.86,
      attackSfx: "beast_slime_atk",
      attackSfxVol: 0.86,
      hurtSfx: "beast_slime_hurt",
      hurtSfxVol: 0.82,
      splatter: "slime",
      deathVfx: "slime",
      deathSplatterCount: 30,
      deathSfx: "slime_splat",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: () => 12,
      characteristic: [
        { id: "loot-shroom-cap", chance: 0.65, offsetX: 10, offsetZ: 2 },
        { id: "loot-aether-quartz", chance: 0.75, minQty: 1, maxQty: 2, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.28,
      grassChance: 0.16,
      bonusFeatherChance: 0.1,
    },
  },
  nightfang_widow: {
    kind: "nightfang_widow",
    name: "Nightfang Widow",
    barColor: "#e65c6b",
    sheet: {
      url: "./mobs/nightfang-widow.png",
      cols: 25,
      cardSize: 68,
      footY: 21 * Math.SQRT2,
      deathLiftY: 3 * Math.SQRT2,
      barY: 48 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 14 },
        attack1: { column: 9, count: 8, fps: 13 },
        attack2: { column: 9, count: 8, fps: 13 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [282, 372], dmg: [15, 20], speed: [74, 82], aggro: 132, xp: [28, 36] },
    combat: {
      attackCd: 0.68,
      attackSfx: "beast_spider_atk",
      attackSfxVol: 0.92,
      hurtSfx: "beast_spider_hurt",
      hurtSfxVol: 0.86,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 30,
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [{ id: "loot-spider-silk", chance: 0.72, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 }],
      woodChance: 0.16,
      grassChance: 0.16,
      bonusFeatherChance: 0.1,
    },
  },
  boneback_spider: {
    kind: "boneback_spider",
    name: "Boneback Spider",
    barColor: "#ef6456",
    sheet: {
      url: "./mobs/boneback-spider.png",
      cols: 25,
      cardSize: 76,
      footY: 20 * Math.SQRT2,
      deathLiftY: 3 * Math.SQRT2,
      barY: 52 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 8, fps: 13 },
        attack1: { column: 9, count: 8, fps: 12 },
        attack2: { column: 9, count: 8, fps: 12 },
        death: { column: 17, count: 8, fps: 10 },
      },
    },
    stats: { hp: [384, 504], dmg: [17, 23], speed: [68, 76], aggro: 138, xp: [34, 44] },
    combat: {
      attackCd: 0.74,
      attackSfx: "beast_spider_atk",
      attackSfxVol: 0.95,
      hurtSfx: "beast_spider_hurt",
      hurtSfxVol: 0.88,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 32,
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-spider-silk", chance: 0.72, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-metal-scraps", chance: 0.5, minQty: 1, maxQty: 2, offsetX: -4, offsetZ: 6 },
      ],
      woodChance: 0.16,
      grassChance: 0.14,
      bonusFeatherChance: 0.08,
      chestBaseChance: 0.18,
    },
  },
  blackfang_wolf: {
    kind: "blackfang_wolf",
    name: "Blackfang Wolf",
    barColor: "#e8844c",
    sheet: {
      url: "./mobs/blackfang-wolf.png",
      cols: 23,
      cardSize: 112,
      footY: 29 * Math.SQRT2,
      barY: 67 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [324, 426], dmg: [15, 21], speed: [74, 84], aggro: 138, xp: [30, 38] },
    combat: {
      attackCd: 0.72,
      attackSfx: "beast_predator_atk",
      attackSfxVol: 0.95,
      hurtSfx: "beast_predator_hurt",
      hurtSfxVol: 0.88,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 30,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "mid",
      characteristic: [
        { id: "loot-wolf-meat", chance: 0.72, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-raw-hide", chance: 0.84, minQty: 1, maxQty: 2, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.16,
      grassChance: 0.16,
      bonusFeatherChance: 0.1,
    },
  },
  ash_warhound: {
    kind: "ash_warhound",
    name: "Ash Warhound",
    barColor: "#ef6456",
    sheet: {
      url: "./mobs/ash-warhound.png",
      cols: 23,
      cardSize: 128,
      footY: 32 * Math.SQRT2,
      barY: 70 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 8, fps: 12 },
        attack2: { column: 7, count: 8, fps: 12 },
        death: { column: 15, count: 8, fps: 10 },
      },
    },
    stats: { hp: [414, 534], dmg: [18, 25], speed: [76, 86], aggro: 148, xp: [38, 48] },
    combat: {
      attackCd: 0.7,
      attackSfx: "beast_predator_atk",
      attackSfxVol: 0.98,
      hurtSfx: "beast_predator_hurt",
      hurtSfxVol: 0.9,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 32,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: () => 8,
      characteristic: [
        { id: "loot-wolf-meat", chance: 0.72, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-leather-scraps", chance: 0.58, minQty: 1, maxQty: 2, offsetX: -6, offsetZ: 4 },
        { id: "loot-raw-hide", chance: 0.88, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.16,
      grassChance: 0.14,
      bonusFeatherChance: 0.08,
      chestBaseChance: 0.22,
    },
  },
  silverback_grizzly: {
    kind: "silverback_grizzly",
    name: "Silverback Grizzly",
    barColor: "#ef6456",
    sheet: {
      url: "./mobs/silverback-grizzly.png",
      cols: 22,
      cardSize: 128,
      footY: 33 * Math.SQRT2,
      barY: 78 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 10 },
        attack1: { column: 7, count: 7, fps: 10 },
        attack2: { column: 7, count: 7, fps: 10 },
        death: { column: 14, count: 8, fps: 9 },
      },
    },
    stats: { hp: [1740, 2460], dmg: [40, 56], speed: [52, 60], aggro: 126, xp: [165, 220] },
    combat: {
      attackCd: 1.0,
      attackSfx: "beast_predator_atk",
      attackSfxVol: 1.0,
      hurtSfx: "beast_predator_hurt",
      hurtSfxVol: 0.92,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 38,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "boss",
      baseGold: danger => Math.round(20 + danger * 14),
      characteristic: [
        { id: "loot-bear-fur", chance: 0.8, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.85, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
      ],
      woodChance: 0.34,
      grassChance: 0.18,
      bonusFeatherChance: 0,
      chestBaseChance: 0.55,
    },
  },
  scarred_war_bear: {
    kind: "scarred_war_bear",
    name: "Scarred War Bear",
    barColor: "#ef4b4b",
    sheet: {
      url: "./mobs/scarred-war-bear.png",
      cols: 22,
      cardSize: 144,
      footY: 37 * Math.SQRT2,
      barY: 81 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 10 },
        attack1: { column: 7, count: 7, fps: 10 },
        attack2: { column: 7, count: 7, fps: 10 },
        death: { column: 14, count: 8, fps: 9 },
      },
    },
    stats: { hp: [2160, 2940], dmg: [48, 66], speed: [54, 62], aggro: 138, xp: [220, 290] },
    combat: {
      attackCd: 0.96,
      attackSfx: "beast_predator_atk",
      attackSfxVol: 1.0,
      hurtSfx: "beast_predator_hurt",
      hurtSfxVol: 0.95,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 42,
      deathSfx: "wolf_death",
    },
    loot: {
      discoveryTier: "boss",
      baseGold: danger => Math.round(28 + danger * 18),
      characteristic: [
        { id: "loot-bear-fur", chance: 0.9, minQty: 2, maxQty: 2, offsetX: 10, offsetZ: 2 },
        { id: "loot-lard", chance: 0.88, minQty: 2, maxQty: 3, offsetX: -6, offsetZ: 4 },
        { id: "loot-bronze", chance: 0.55, minQty: 1, maxQty: 2, offsetX: 4, offsetZ: 6 },
      ],
      woodChance: 0.3,
      grassChance: 0.14,
      bonusFeatherChance: 0,
      chestBaseChance: 0.68,
    },
  },
  skeleton: {
    kind: "skeleton",
    name: "Skeleton",
    barColor: "#ef6456",
    sheet: {
      url: "./mobs/skeleton.png",
      cols: 20,
      cardSize: 96,
      footY: 31 * Math.SQRT2,
      barY: 70 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 6, fps: 8 },
        attack2: { column: 7, count: 6, fps: 8 },
        death: { column: 13, count: 7, fps: 8 },
      },
    },
    stats: { hp: [204, 414], dmg: [10, 22], speed: [46, 56], aggro: 112, xp: [18, 38] },
    combat: {
      attackCd: 0.85,
      attackSfx: "skeleton_atk",
      attackSfxVol: 0.85,
      hurtSfx: "skeleton_hurt",
      hurtSfxVol: 0.85,
      splatter: "bone",
      deathVfx: "bone",
      deathSplatterCount: 28,
      deathSfx: "skeleton_death",
    },
    loot: {
      discoveryTier: "mid",
      baseGold: danger => Math.round(4 + danger * 6),
      characteristic: [
        { id: "loot-scraps", chance: 0.42, offsetX: 8, offsetZ: 2 },
        { id: "loot-stone", chance: 0.28, offsetX: -6, offsetZ: 3 },
        { id: "loot-aether-quartz", chance: 0.28, offsetX: 4, offsetZ: -6 },
      ],
      woodChance: 0.14,
      grassChance: 0,
      bonusFeatherChance: 0,
      chestBaseChance: 0.18,
    },
  },
};

export const MOB_SPECS: Record<MobKind, MobSheetSpec> = Object.fromEntries(
  (Object.keys(CREATURES) as MobKind[]).map(k => [k, CREATURES[k].sheet])
) as Record<MobKind, MobSheetSpec>;

export const MOB_NAMES: Record<MobKind, string> = Object.fromEntries(
  (Object.keys(CREATURES) as MobKind[]).map(k => [k, CREATURES[k].name])
) as Record<MobKind, string>;

const lerpRange = (lo: number, hi: number, t: number) => lo + (hi - lo) * t;

/** Fixed characteristic creature stats with natural individual variance (never inflated by player level or stretch). */
export function rollCreatureStats(kind: MobKind, zoneHint = 0.5) {
  const def = CREATURES[kind];
  const r = Math.random();
  const s =
    kind === "human"
      ? lerpRange(
          zoneHint < 0.4 ? BANDIT_CONFIG.meadowMin : BANDIT_CONFIG.forestMin,
          zoneHint < 0.4 ? BANDIT_CONFIG.meadowMax : BANDIT_CONFIG.forestMax,
          r
        )
      : r;
  return {
    baseHp: Math.round(lerpRange(def.stats.hp[0], def.stats.hp[1], s)),
    baseDmg: Math.round(lerpRange(def.stats.dmg[0], def.stats.dmg[1], s)),
    speed: Math.round(lerpRange(def.stats.speed[0], def.stats.speed[1], Math.random())),
    aggro: def.stats.aggro,
    xp: Math.round(lerpRange(def.stats.xp[0], def.stats.xp[1], s)),
    strength: s,
  };
}

export const FARM_ANIMAL_KINDS: ReadonlySet<MobKind> = new Set<MobKind>([
  "chicken",
  "speckled_hen",
  "barn_rooster",
  "pig",
  "brood_sow",
  "cow",
  "highland_cow",
  "pasture_bull",
]);

export function isFarmAnimalKind(kind: MobKind): boolean {
  return FARM_ANIMAL_KINDS.has(kind);
}

/**
 * Sparse short-road 3-chunk test stretch encounters (south meadow -> woodland edge -> deep northern forest).
 * Kept intentionally sparse (~1 encounter per ~950px, well clear of all 5 campfires at rows 2805, 1757, 690, -1840, -5420);
 * bandits + their Boss/Chieftain garrison one overrun camp per stretch via `spawner.ts`.
 */
export const ENCOUNTER_SLOTS: readonly { row: number; kind: MobKind; offsetX: number }[] = [
  { row: 3100, kind: "slime", offsetX: 20 },
  { row: 2320, kind: "boar", offsetX: -14 },
  { row: 1360, kind: "chicken", offsetX: 18 },
  { row: 1010, kind: "slime", offsetX: -12 },
  { row: 210, kind: "shroom", offsetX: 10 },
  { row: -620, kind: "boar", offsetX: -12 },
  { row: -1280, kind: "shroom", offsetX: 10 },
  { row: -2640, kind: "wolf", offsetX: -10 },
  { row: -3580, kind: "spider", offsetX: 14 },
  { row: -4540, kind: "bear", offsetX: 0 },
  { row: -6420, kind: "wolf", offsetX: 8 },
];

export const BIOME_SPAWN_POOLS: readonly { kinds: readonly MobKind[]; minRow: number; maxRow: number }[] = [
  { kinds: ["slime", "boar", "shroom", "wolf", "pig", "chicken"], minRow: 320, maxRow: 2980 },
  { kinds: ["boar", "wolf", "spider", "shroom", "skeleton"], minRow: -3520, maxRow: -60 },
  { kinds: ["wolf", "spider", "shroom", "boar", "skeleton"], minRow: -6820, maxRow: -3720 },
];
