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
  | "ccChance"
  | "damageAmp"
  | "epCostMult"
  | "critChance"
  | "pierceCount"
  | "ccDuration"
  | "efctChance"
  | "ccBreak"
  | "blockChance"
  | "dodgeChance"
  | "moveSpeed"
  | "attackSpeed"
  | "castSpeed"
  | "maxHp"
  | "maxEp"
  | "hpRegen"
  | "epRegen"
  | "efctDuration"
  | "abilityRegen"
  | "dropRateMult"
  | "rareFindMult"
  | "critDmgMult"
  | "blockDmgRdct"
  | "minBasicAtkDmg"
  | "maxBasicAtkDmg"
  | "parryChance";

export interface SpeciesStatBaseline {
  baseHp: number;
  hpPerLevel?: number;
  baseEp?: number;
  epPerLevel?: number;
  baseMoveSpeed: number;
  baseAttackSpeed: number;
  dmgMin: number;
  dmgMax: number;
  dmgPerLevel?: number;
}

export interface HeroStatInput {
  level: number;
  exp: number;
  unspentSP: number;
  allocated: CoreStatAllocation;
  equipStats: Required<ItemStats>;
  hasWeapon: boolean;
  /** True when wielding a melee weapon (1H or 2H melee; false when unarmed or holding a 2H Bow). */
  hasMeleeWeapon?: boolean;
  isDualWield: boolean;
  /** Active temporary buffs (e.g. Boar Tusk / Shroom Cap / Flurry Haste / 3★ Well Fed / Shrine Prayers). */
  powerBuff?: number;
  hasteActive?: boolean;
  wellFedActive?: boolean;
  prayerWardActive?: boolean;
  prayerFortuneActive?: boolean;
  prayerZealActive?: boolean;
  /** Slice 11 10-minute Biome & Legendary Fish Feast buffs. */
  fishFortuneActive?: boolean;
  fishCarapaceActive?: boolean;
  fishQuicksilverActive?: boolean;
  fishNighteyeActive?: boolean;
  fishLeviathanActive?: boolean;
  /** Optional baseline overrides used when computing shared 4-stat sheets for NPCs & wildlife. */
  speciesBase?: SpeciesStatBaseline;
}

/**
 * Full reduced stat snapshot (Core + Expanded Slice 5 Children + Parry).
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
  ccChance: number;

  // Power children
  damageAmp: number;
  epCostMult: number;
  critChance: number;
  pierceCount: number;
  ccDuration: number;
  efctChance: number;
  ccBreak: number;

  // Speed children
  blockChance: number;
  dodgeChance: number;
  moveSpeed: number;
  attackSpeed: number;
  castSpeed: number;

  // Energy children
  maxHp: number;
  maxEp: number;
  hpRegen: number;
  epRegen: number;
  efctDuration: number;
  abilityRegen: number;

  // Luck children
  dropRateMult: number;
  rareFindMult: number;

  // Childless combat stats
  critDmgMult: number;
  blockDmgRdct: number;
  minBasicAtkDmg: number;
  maxBasicAtkDmg: number;
  /** Weapon-on-weapon melee deflect chance (separate from BlockChance; triggers ~1s COUNTER! QTE on Bot). */
  parryChance: number;
}

export const SP_PER_LEVEL = 3;

export const WELL_FED_MAX_HP_MULT = 0.1;
export const WELL_FED_HP_REGEN = 4.2;
export const WELL_FED_EP_REGEN = 1.2;

export const PRAYER_BUFF_DURATION_SEC = 600;
export const PRAYER_WARD_MAX_HP_MULT = 0.15;
export const PRAYER_WARD_HP_REGEN = 4.8;
export const PRAYER_WARD_BLOCK_BONUS = 0.1;
export const PRAYER_FORTUNE_LUCK_BONUS = 6;
export const PRAYER_FORTUNE_XP_GOLD_MULT = 0.25;
export const PRAYER_ZEAL_POWER_BONUS = 4;
export const PRAYER_ZEAL_ENERGY_BONUS = 4;
export const PRAYER_ZEAL_SPD_MULT = 0.12;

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
  const l = Math.max(0, level - 1);
  return Math.round(80 + l * 60 + l * l * 6);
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

/** Shared 4-stat parent-child stat calculator for the Bot, Humanoid NPCs, and Wildlife. */
export function computeActorStats(input: HeroStatInput, extraMods?: StatModifiers): ComputedStats {
  const { level, exp, unspentSP, allocated, equipStats, hasWeapon, isDualWield, speciesBase } = input;
  const hasMeleeWeapon = input.hasMeleeWeapon ?? hasWeapon;
  const add = extraMods?.add ?? {};
  const mult = extraMods?.mult ?? {};

  // Parent Core Stats: Current = (Base + AllAddMods) * (AllMultMods)
  const power = Math.round(
    evalParent(
      BASE_CORE_STATS.power,
      allocated.power +
        equipStats.power +
        (input.powerBuff ?? 0) +
        (input.prayerZealActive ? PRAYER_ZEAL_POWER_BONUS : 0) +
        (input.fishLeviathanActive ? 4 : 0) +
        (add.power ?? 0),
      mult.power ?? 0
    )
  );
  const speed = Math.round(
    evalParent(
      BASE_CORE_STATS.speed,
      allocated.speed +
        equipStats.speed +
        (input.fishLeviathanActive ? 4 : 0) +
        (add.speed ?? 0),
      mult.speed ?? 0
    )
  );
  const energy = Math.round(
    evalParent(
      BASE_CORE_STATS.energy,
      allocated.energy +
        equipStats.energy +
        (input.prayerZealActive ? PRAYER_ZEAL_ENERGY_BONUS : 0) +
        (input.fishNighteyeActive ? 3 : 0) +
        (input.fishLeviathanActive ? 4 : 0) +
        (add.energy ?? 0),
      mult.energy ?? 0
    )
  );
  const luck = Math.round(
    evalParent(
      BASE_CORE_STATS.luck,
      allocated.luck +
        equipStats.luck +
        (input.prayerFortuneActive ? PRAYER_FORTUNE_LUCK_BONUS : 0) +
        (input.fishFortuneActive ? 5 : 0) +
        (input.fishLeviathanActive ? 4 : 0) +
        (add.luck ?? 0),
      mult.luck ?? 0
    )
  );

  // Level children (+ subtle LCK nudge on CCchance)
  const accuracy = clamp(evalChild(0.88, level, 0.004, add.accuracy ?? 0, mult.accuracy ?? 0), 0.5, 0.99);
  const attackEpCost = Math.max(
    0,
    evalChild(0.4, level, 0.35, add.attackEpCost ?? 0, mult.attackEpCost ?? 0)
  );
  const ccChance = clamp(
    evalChild(0.06, level, 0.006, luck * 0.004 + (add.ccChance ?? 0), mult.ccChance ?? 0),
    0.02,
    0.58
  );

  // Power children (+ subtle LCK nudge on Crit & EfctChance)
  const damageAmp = Math.max(0.5, evalChild(1.0, power, 0.065, add.damageAmp ?? 0, mult.damageAmp ?? 0));
  const epCostMult = Math.max(
    0.5,
    evalChild(1.0, Math.max(0, power - 1), 0.02, add.epCostMult ?? 0, mult.epCostMult ?? 0)
  );
  const critChance = clamp(
    evalChild(
      0.08,
      power,
      0.014,
      luck * 0.008 + (isDualWield ? 0.05 : 0) + (input.fishNighteyeActive ? 0.06 : 0) + (add.critChance ?? 0),
      mult.critChance ?? 0
    ),
    0,
    0.75
  );
  const pierceCount = clamp(
    Math.floor(evalChild(0, Math.max(0, power - 1), 0.14, add.pierceCount ?? 0, mult.pierceCount ?? 0)),
    0,
    10
  );
  const ccDuration = clamp(
    evalChild(0.72, power, 0.028, add.ccDuration ?? 0, mult.ccDuration ?? 0),
    0.35,
    2.6
  );
  const efctChance = clamp(
    evalChild(0.1, power, 0.012, luck * 0.006 + (add.efctChance ?? 0), mult.efctChance ?? 0),
    0.03,
    0.72
  );
  const ccBreak = clamp(
    evalChild(0, Math.max(0, power - 1), 0.018, add.ccBreak ?? 0, mult.ccBreak ?? 0),
    0,
    0.65
  );

  // Speed children (nerfed reflex Block scaling from SPD; main Block comes from Shields/Hardened/Abilities/Prayer Ward)
  const blockChance = clamp(
    evalChild(
      0.02,
      speed,
      0.005,
      (input.prayerWardActive ? PRAYER_WARD_BLOCK_BONUS : 0) +
        (input.fishCarapaceActive ? 0.08 : 0) +
        (add.blockChance ?? 0),
      mult.blockChance ?? 0
    ),
    0,
    0.55
  );
  const dodgeChance = clamp(
    evalChild(0.03, speed, 0.01, luck * 0.005 + (add.dodgeChance ?? 0), mult.dodgeChance ?? 0),
    0,
    0.45
  );
  const moveBase = speciesBase ? speciesBase.baseMoveSpeed : 88;
  const moveScale = speciesBase ? 2.1 : 3.2;
  const moveSpeed = clamp(
    evalChild(
      moveBase,
      speed,
      moveScale,
      (input.hasteActive ? 22 : 0) + (input.fishQuicksilverActive ? 16 : 0) + (add.moveSpeed ?? 0),
      mult.moveSpeed ?? 0
    ),
    26,
    195
  );
  const atkSpdBase = speciesBase ? speciesBase.baseAttackSpeed : 1.12;
  const atkSpdScale = speciesBase ? 0.032 : 0.045;
  const attackSpeed = clamp(
    evalChild(
      atkSpdBase,
      speed,
      atkSpdScale,
      add.attackSpeed ?? 0,
      (input.hasteActive ? 0.32 : 0) +
        (input.prayerZealActive ? PRAYER_ZEAL_SPD_MULT : 0) +
        (input.fishQuicksilverActive ? 0.18 : 0) +
        (mult.attackSpeed ?? 0)
    ),
    0.45,
    3.4
  );
  const castSpeed = clamp(
    evalChild(
      1.0,
      Math.max(0, speed - 1),
      0.035,
      add.castSpeed ?? 0,
      (input.hasteActive ? 0.25 : 0) +
        (input.prayerZealActive ? PRAYER_ZEAL_SPD_MULT : 0) +
        (input.fishQuicksilverActive ? 0.18 : 0) +
        (mult.castSpeed ?? 0)
    ),
    0.5,
    2.6
  );

  // Energy children (armor HP/EP bonuses add directly as child AddMods; Well Fed, Blessing of Iron & Fish Feasts add MaxHP/Regen)
  const wellFedHpMult =
    (input.wellFedActive ? WELL_FED_MAX_HP_MULT : 0) +
    (input.prayerWardActive ? PRAYER_WARD_MAX_HP_MULT : 0) +
    (input.fishCarapaceActive ? 0.12 : 0);
  const wellFedHpRegen =
    (input.wellFedActive ? WELL_FED_HP_REGEN : 0) +
    (input.prayerWardActive ? PRAYER_WARD_HP_REGEN : 0) +
    (input.fishCarapaceActive ? 5.5 : 0);
  const wellFedEpRegen =
    (input.wellFedActive ? WELL_FED_EP_REGEN : 0) + (input.fishNighteyeActive ? 2.0 : 0);
  const hpBase = speciesBase ? speciesBase.baseHp : 270;
  const hpEnergyScale = speciesBase ? Math.max(10, Math.round(hpBase * 0.085)) : 26;
  const hpLvlAdd = (level - 1) * (speciesBase?.hpPerLevel ?? 22);
  const maxHp = Math.max(
    40,
    Math.round(
      evalChild(
        hpBase,
        speciesBase ? Math.max(0, energy - 1) : energy,
        hpEnergyScale,
        hpLvlAdd + equipStats.hp + (add.maxHp ?? 0),
        wellFedHpMult + (mult.maxHp ?? 0)
      )
    )
  );
  const epBase = speciesBase ? (speciesBase.baseEp ?? 36) : 44;
  const epEnergyScale = speciesBase ? 6 : 6;
  const epLvlAdd = (level - 1) * (speciesBase?.epPerLevel ?? 3);
  const maxEp = Math.max(
    10,
    Math.round(
      evalChild(
        epBase,
        speciesBase ? Math.max(0, energy - 1) : energy,
        epEnergyScale,
        epLvlAdd + equipStats.ep + (add.maxEp ?? 0),
        mult.maxEp ?? 0
      )
    )
  );
  const hpRegen = Math.max(0, evalChild(2.4, energy, 1.1, wellFedHpRegen + (add.hpRegen ?? 0), mult.hpRegen ?? 0));
  const epRegen = Math.max(0, evalChild(3.0, energy, 0.65, wellFedEpRegen + (add.epRegen ?? 0), mult.epRegen ?? 0));
  const efctDuration = clamp(
    evalChild(2.5, Math.max(0, energy - 1), 0.12, add.efctDuration ?? 0, mult.efctDuration ?? 0),
    1.2,
    8.0
  );
  const abilityRegen = clamp(
    evalChild(1.0, Math.max(0, energy - 1), 0.04, add.abilityRegen ?? 0, mult.abilityRegen ?? 0),
    0.5,
    2.8
  );

  // Luck children
  const dropRateMult = clamp(
    evalChild(1.0, Math.max(0, luck - 1), 0.06, add.dropRateMult ?? 0, mult.dropRateMult ?? 0),
    1.0,
    2.8
  );
  const rareFindMult = clamp(
    evalChild(1.0, Math.max(0, luck - 1), 0.08, add.rareFindMult ?? 0, mult.rareFindMult ?? 0),
    1.0,
    3.4
  );

  // Childless combat stats
  const critDmgMult = Math.max(1.1, evalChild(1.65, 0, 0, add.critDmgMult ?? 0, mult.critDmgMult ?? 0));
  const blockDmgRdct = clamp(evalChild(0.45, 0, 0, add.blockDmgRdct ?? 0, mult.blockDmgRdct ?? 0), 0.1, 0.85);
  const baseMin = speciesBase ? speciesBase.dmgMin : hasWeapon ? 10 : 7;
  const baseMax = speciesBase ? speciesBase.dmgMax : hasWeapon ? 14 : 11;
  const dmgLvlStep = speciesBase?.dmgPerLevel ?? 1.1;
  const minBasicAtkDmg = Math.max(
    1,
    Math.round(evalChild(baseMin, 0, 0, (level - 1) * dmgLvlStep + (add.minBasicAtkDmg ?? 0), mult.minBasicAtkDmg ?? 0))
  );
  const maxBasicAtkDmg = Math.max(
    minBasicAtkDmg,
    Math.round(
      evalChild(
        baseMax,
        0,
        0,
        (level - 1) * (speciesBase ? dmgLvlStep * 1.22 : 1.4) + (add.maxBasicAtkDmg ?? 0),
        mult.maxBasicAtkDmg ?? 0
      )
    )
  );
  // Rare in early levels (1.5% at Lv.1 / SPD 1), scaling primarily with Speed (+0.45%/SPD) and secondarily with Level (+0.15%/Lv).
  const parryChance = hasMeleeWeapon
    ? clamp(
        evalChild(
          0.015,
          Math.max(0, speed - 1),
          0.0045,
          Math.max(0, level - 1) * 0.0015 + (isDualWield ? 0.01 : 0) + (add.parryChance ?? 0),
          mult.parryChance ?? 0
        ),
        0,
        0.22
      )
    : 0;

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
    ccChance,
    damageAmp,
    epCostMult,
    critChance,
    pierceCount,
    ccDuration,
    efctChance,
    ccBreak,
    blockChance,
    dodgeChance,
    moveSpeed,
    attackSpeed,
    castSpeed,
    maxHp,
    maxEp,
    hpRegen,
    epRegen,
    efctDuration,
    abilityRegen,
    dropRateMult,
    rareFindMult,
    critDmgMult,
    blockDmgRdct,
    minBasicAtkDmg,
    maxBasicAtkDmg,
    parryChance,
  };
}

/** Compute the complete parent-child stat sheet for the Bot. */
export function computeHeroStats(input: HeroStatInput, extraMods?: StatModifiers): ComputedStats {
  return computeActorStats(input, extraMods);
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

/** Effective ability cooldown in seconds after Energy's AbilityRegen recovery multiplier. */
export function effectiveCooldown(baseCd: number, stats: ComputedStats): number {
  if (baseCd <= 0) return 0;
  return Math.max(0.25, baseCd / Math.max(0.35, stats.abilityRegen));
}
