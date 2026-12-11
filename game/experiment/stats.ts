import type { ItemStats } from "./equipment";

/** Core parent stats that can be increased via UnspentSP (Level is stored unmodified). */
export type CoreStatKey = "power" | "speed" | "energy" | "luck";

export type CoreStatAllocation = Record<CoreStatKey, number>;

export interface StatModifiers {
  add?: Partial<Record<CoreStatKey | ChildStatKey, number>>;
  /** Multiplicative bonus deltas summed onto 1.0 (e.g. 0.2 => ×1.20). */
  mult?: Partial<Record<CoreStatKey | ChildStatKey, number>>;
}

export type ChildStatKey =
  | "accuracy"
  | "attackEpCost"
  | "damageAmp"
  | "epCostMult"
  | "critChance"
  | "blockChance"
  | "dodgeChance"
  | "moveSpeed"
  | "attackSpeed"
  | "maxHp"
  | "maxEp"
  | "hpRegen"
  | "epRegen"
  | "dropRateMult"
  | "rareFindMult"
  | "critDmgMult"
  | "blockDmgRdct"
  | "minBasicAtkDmg"
  | "maxBasicAtkDmg";

export interface HeroStatInput {
  level: number;
  exp: number;
  unspentSP: number;
  allocated: CoreStatAllocation;
  equipStats: Required<ItemStats>;
  hasWeapon: boolean;
  isDualWield: boolean;
  /** Active temporary buffs (e.g. Boar Tusk / Shroom Cap / Flurry Haste / 3★ Well Fed). */
  powerBuff?: number;
  hasteActive?: boolean;
  wellFedActive?: boolean;
}

/**
 * Full reduced stat snapshot (BR_Stat_Concepts.txt + Luck).
 * Parent formula: Current = (Base + AddMods) * MultMods
 * Child formula:  Current = (Base + ParentCurrent * ScalingFactor + AddMods) * MultMods
 */
export interface ComputedStats {
  // Progression (unmodified by stat modifiers)
  level: number;
  exp: number;
  nextLvlExp: number;
  unspentSP: number;

  // Core parent stats (Power, Speed, Energy, Luck)
  power: number;
  speed: number;
  energy: number;
  luck: number;

  // Level children
  accuracy: number;
  attackEpCost: number;

  // Power children
  damageAmp: number;
  epCostMult: number;
  critChance: number;

  // Speed children
  blockChance: number;
  dodgeChance: number;
  moveSpeed: number;
  attackSpeed: number;

  // Energy children
  maxHp: number;
  maxEp: number;
  hpRegen: number;
  epRegen: number;

  // Luck children
  dropRateMult: number;
  rareFindMult: number;

  // Childless combat stats
  critDmgMult: number;
  blockDmgRdct: number;
  minBasicAtkDmg: number;
  maxBasicAtkDmg: number;
}

export const SP_PER_LEVEL = 3;

export const WELL_FED_MAX_HP_MULT = 0.1;
export const WELL_FED_HP_REGEN = 1.8;
export const WELL_FED_EP_REGEN = 1.2;

export const BASE_CORE_STATS: Readonly<CoreStatAllocation> = {
  power: 1,
  speed: 1,
  energy: 1,
  luck: 1,
};

export function createEmptyAllocation(): CoreStatAllocation {
  return { power: 0, speed: 0, energy: 0, luck: 0 };
}

export function getNextLevelExp(level: number): number {
  return 40 + Math.max(0, level - 1) * 30;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function evalParent(base: number, add = 0, multBonus = 0): number {
  return Math.max(0, (base + add) * (1 + multBonus));
}

function evalChild(base: number, parentVal: number, scale: number, add = 0, multBonus = 0): number {
  return (base + parentVal * scale + add) * (1 + multBonus);
}

/** Compute the complete parent-child stat sheet for the Bot. */
export function computeHeroStats(input: HeroStatInput, extraMods?: StatModifiers): ComputedStats {
  const { level, exp, unspentSP, allocated, equipStats, hasWeapon, isDualWield } = input;
  const add = extraMods?.add ?? {};
  const mult = extraMods?.mult ?? {};

  // Parent Core Stats: Current = (Base + AllAddMods) * (AllMultMods)
  const power = Math.round(
    evalParent(
      BASE_CORE_STATS.power,
      allocated.power + equipStats.power + (input.powerBuff ?? 0) + (add.power ?? 0),
      mult.power ?? 0
    )
  );
  const speed = Math.round(
    evalParent(BASE_CORE_STATS.speed, allocated.speed + equipStats.speed + (add.speed ?? 0), mult.speed ?? 0)
  );
  const energy = Math.round(
    evalParent(BASE_CORE_STATS.energy, allocated.energy + equipStats.energy + (add.energy ?? 0), mult.energy ?? 0)
  );
  const luck = Math.round(
    evalParent(BASE_CORE_STATS.luck, allocated.luck + equipStats.luck + (add.luck ?? 0), mult.luck ?? 0)
  );

  // Level children
  const accuracy = clamp(evalChild(0.88, level, 0.004, add.accuracy ?? 0, mult.accuracy ?? 0), 0.5, 0.99);
  const attackEpCost = Math.max(
    0,
    evalChild(0.4, level, 0.35, add.attackEpCost ?? 0, mult.attackEpCost ?? 0)
  );

  // Power children
  const damageAmp = Math.max(0.5, evalChild(1.0, power, 0.065, add.damageAmp ?? 0, mult.damageAmp ?? 0));
  const epCostMult = Math.max(
    0.5,
    evalChild(1.0, Math.max(0, power - 1), 0.02, add.epCostMult ?? 0, mult.epCostMult ?? 0)
  );
  const critChance = clamp(
    evalChild(0.08, power, 0.014, luck * 0.008 + (isDualWield ? 0.05 : 0) + (add.critChance ?? 0), mult.critChance ?? 0),
    0,
    0.75
  );

  // Speed children
  const blockChance = clamp(evalChild(0.04, speed, 0.012, add.blockChance ?? 0, mult.blockChance ?? 0), 0, 0.5);
  const dodgeChance = clamp(
    evalChild(0.03, speed, 0.01, luck * 0.005 + (add.dodgeChance ?? 0), mult.dodgeChance ?? 0),
    0,
    0.45
  );
  const moveSpeed = clamp(
    evalChild(88, speed, 3.2, (input.hasteActive ? 22 : 0) + (add.moveSpeed ?? 0), mult.moveSpeed ?? 0),
    55,
    185
  );
  const attackSpeed = clamp(
    evalChild(1.12, speed, 0.045, add.attackSpeed ?? 0, (input.hasteActive ? 0.32 : 0) + (mult.attackSpeed ?? 0)),
    0.5,
    3.2
  );

  // Energy children (armor HP/EP bonuses add directly as child AddMods; 3★ Well Fed adds +10% MaxHP, +1.8 HPregen, +1.2 EPregen)
  const wellFedHpMult = input.wellFedActive ? WELL_FED_MAX_HP_MULT : 0;
  const wellFedHpRegen = input.wellFedActive ? WELL_FED_HP_REGEN : 0;
  const wellFedEpRegen = input.wellFedActive ? WELL_FED_EP_REGEN : 0;
  const maxHp = Math.max(
    20,
    Math.round(
      evalChild(90, energy, 10, (level - 1) * 8 + equipStats.hp + (add.maxHp ?? 0), wellFedHpMult + (mult.maxHp ?? 0))
    )
  );
  const maxEp = Math.max(
    10,
    Math.round(evalChild(44, energy, 6, (level - 1) * 3 + equipStats.ep + (add.maxEp ?? 0), mult.maxEp ?? 0))
  );
  const hpRegen = Math.max(0, evalChild(1.2, energy, 0.55, wellFedHpRegen + (add.hpRegen ?? 0), mult.hpRegen ?? 0));
  const epRegen = Math.max(0, evalChild(3.0, energy, 0.65, wellFedEpRegen + (add.epRegen ?? 0), mult.epRegen ?? 0));

  // Luck children
  const dropRateMult = clamp(
    evalChild(1.0, Math.max(0, luck - 1), 0.06, add.dropRateMult ?? 0, mult.dropRateMult ?? 0),
    1.0,
    2.5
  );
  const rareFindMult = clamp(
    evalChild(1.0, Math.max(0, luck - 1), 0.08, add.rareFindMult ?? 0, mult.rareFindMult ?? 0),
    1.0,
    3.0
  );

  // Childless stats
  const critDmgMult = Math.max(1.1, evalChild(1.65, 0, 0, add.critDmgMult ?? 0, mult.critDmgMult ?? 0));
  const blockDmgRdct = clamp(evalChild(0.45, 0, 0, add.blockDmgRdct ?? 0, mult.blockDmgRdct ?? 0), 0.1, 0.85);
  const baseMin = hasWeapon ? 10 : 7;
  const baseMax = hasWeapon ? 14 : 11;
  const minBasicAtkDmg = Math.max(
    1,
    Math.round(evalChild(baseMin, 0, 0, (level - 1) * 1.1 + (add.minBasicAtkDmg ?? 0), mult.minBasicAtkDmg ?? 0))
  );
  const maxBasicAtkDmg = Math.max(
    minBasicAtkDmg,
    Math.round(evalChild(baseMax, 0, 0, (level - 1) * 1.4 + (add.maxBasicAtkDmg ?? 0), mult.maxBasicAtkDmg ?? 0))
  );

  return {
    level,
    exp,
    nextLvlExp: getNextLevelExp(level),
    unspentSP,
    power,
    speed,
    energy,
    luck,
    accuracy,
    attackEpCost,
    damageAmp,
    epCostMult,
    critChance,
    blockChance,
    dodgeChance,
    moveSpeed,
    attackSpeed,
    maxHp,
    maxEp,
    hpRegen,
    epRegen,
    dropRateMult,
    rareFindMult,
    critDmgMult,
    blockDmgRdct,
    minBasicAtkDmg,
    maxBasicAtkDmg,
  };
}

/** Roll basic attack damage using Min/MaxBasicAtkDmg scaled by Power's DamageAmp. */
export function rollBasicAttackDamage(stats: ComputedStats): number {
  const span = Math.max(0, stats.maxBasicAtkDmg - stats.minBasicAtkDmg);
  const baseRoll = stats.minBasicAtkDmg + Math.random() * span;
  return Math.max(1, Math.round(baseRoll * stats.damageAmp));
}

/** Effective EP cost for an attack or ability after Power's EPcostMult. */
export function effectiveEpCost(baseCost: number, stats: ComputedStats): number {
  return Math.max(0, Math.round(baseCost * stats.epCostMult));
}
