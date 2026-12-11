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
  | "chicken";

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
] as const;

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
    splatter: "blood" | "slime";
    deathVfx: "blood" | "slime" | "feathers";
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
      atk2LiftY: 4 * Math.SQRT2,
      barY: 70 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 12 },
        attack1: { column: 7, count: 6, fps: 8 },
        attack2: { column: 20, count: 7, fps: 8 },
        death: { column: 13, count: 7, fps: 8 },
      },
    },
    stats: { hp: [72, 155], dmg: [8, 20], speed: [44, 54], aggro: 108, xp: [26, 62] },
    combat: {
      attackCd: 0.85,
      attack2Cd: 0.96,
      attackSfx: "hit_unarmed",
      attackSfxVol: 0.78,
      splatter: "blood",
      deathVfx: "blood",
      deathSplatterCount: 28,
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
    stats: { hp: [18, 26], dmg: [1, 3], speed: [40, 46], aggro: 60, xp: [5, 7] },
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
    stats: { hp: [42, 56], dmg: [4, 6], speed: [42, 48], aggro: 82, xp: [10, 13] },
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
      characteristic: [{ id: "loot-pork-chop", chance: 0.42, offsetX: 10, offsetZ: 2 }],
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
      cardSize: 80,
      footY: 36 * Math.SQRT2,
      deathLiftY: 4 * Math.SQRT2,
      barY: 78 * Math.SQRT2,
      clips: {
        idle: { column: 0, count: 1, fps: 8 },
        move: { column: 1, count: 6, fps: 8 },
        attack1: { column: 7, count: 8, fps: 10 },
        attack2: { column: 7, count: 8, fps: 10 },
        death: { column: 15, count: 6, fps: 9 },
      },
    },
    stats: { hp: [66, 86], dmg: [5, 7], speed: [34, 40], aggro: 78, xp: [13, 17] },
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
      characteristic: [{ id: "loot-cow-milk", chance: 0.42, offsetX: 10, offsetZ: 2 }],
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
    stats: { hp: [74, 98], dmg: [6, 9], speed: [32, 38], aggro: 90, xp: [15, 19] },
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
    stats: { hp: [72, 96], dmg: [9, 13], speed: [62, 70], aggro: 118, xp: [19, 24] },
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
      characteristic: [{ id: "loot-boar-tusk", chance: 0.38, offsetX: 10, offsetZ: 2 }],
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
    stats: { hp: [78, 104], dmg: [8, 12], speed: [38, 46], aggro: 96, xp: [20, 26] },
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
      characteristic: [{ id: "loot-shroom-cap", chance: 0.42, offsetX: 10, offsetZ: 2 }],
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
    stats: { hp: [58, 78], dmg: [10, 14], speed: [66, 74], aggro: 122, xp: [20, 25] },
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
    stats: { hp: [62, 84], dmg: [10, 14], speed: [70, 78], aggro: 128, xp: [20, 26] },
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
      characteristic: [{ id: "loot-wolf-meat", chance: 0.38, offsetX: 10, offsetZ: 2 }],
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
      cardSize: 80,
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
    stats: { hp: [420, 640], dmg: [32, 48], speed: [50, 58], aggro: 118, xp: [105, 145] },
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
      characteristic: [{ id: "loot-bear-fur", chance: 0.55, offsetX: 10, offsetZ: 2 }],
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
    stats: { hp: [100, 100], dmg: [0, 0], speed: [36, 36], aggro: 0, xp: [0, 0] },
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
    stats: { hp: [100, 100], dmg: [0, 0], speed: [36, 36], aggro: 0, xp: [0, 0] },
    combat: { attackCd: 1, attackSfx: "hit_unarmed", splatter: "blood", deathVfx: "blood", deathSplatterCount: 0 },
    loot: { discoveryTier: "weak", characteristic: [], woodChance: 0, grassChance: 0, bonusFeatherChance: 0 },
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

/** Base 3-chunk northern road encounters (south meadow -> woodland edge -> deep northern forest). */
export const ENCOUNTER_SLOTS: readonly { row: number; kind: MobKind; offsetX: number }[] = [
  { row: 3080, kind: "pig", offsetX: -14 },
  { row: 2620, kind: "chicken", offsetX: 22 },
  { row: 2595, kind: "chicken", offsetX: 38 },
  { row: 2240, kind: "chicken", offsetX: -20 },
  { row: 1580, kind: "chicken", offsetX: 18 },
  { row: 1555, kind: "chicken", offsetX: -16 },
  { row: 900, kind: "chicken", offsetX: -22 },
  { row: 3045, kind: "pig", offsetX: 16 },
  { row: 2480, kind: "cow", offsetX: 12 },
  { row: 1860, kind: "slime", offsetX: -14 },
  { row: 1825, kind: "slime", offsetX: 16 },
  { row: 1220, kind: "cow", offsetX: -14 },
  { row: 1185, kind: "pig", offsetX: 16 },
  { row: 560, kind: "human", offsetX: 0 },
  { row: -140, kind: "boar", offsetX: -14 },
  { row: -175, kind: "boar", offsetX: 16 },
  { row: -840, kind: "shroom", offsetX: 6 },
  { row: -1440, kind: "wolf", offsetX: -14 },
  { row: -1475, kind: "wolf", offsetX: 16 },
  { row: -2420, kind: "spider", offsetX: -14 },
  { row: -2455, kind: "spider", offsetX: 16 },
  { row: -3160, kind: "human", offsetX: -10 },
  { row: -3200, kind: "human", offsetX: 14 },
  { row: -3960, kind: "shroom", offsetX: -14 },
  { row: -3995, kind: "shroom", offsetX: 16 },
  { row: -4720, kind: "bear", offsetX: 0 },
  { row: -5880, kind: "spider", offsetX: -14 },
  { row: -5915, kind: "wolf", offsetX: 16 },
  { row: -6460, kind: "bear", offsetX: -8 },
  { row: -6880, kind: "human", offsetX: 0 },
];

export const BIOME_SPAWN_POOLS: readonly { kinds: readonly MobKind[]; minRow: number; maxRow: number }[] = [
  { kinds: ["pig", "cow", "slime", "boar", "chicken"], minRow: 320, maxRow: 2980 },
  { kinds: ["boar", "wolf", "spider", "shroom"], minRow: -3520, maxRow: -60 },
  { kinds: ["wolf", "spider", "shroom", "boar"], minRow: -6820, maxRow: -3720 },
];
